import { get } from 'gitea-react-toolkit'
import { core } from 'scripture-resources-rcl'
import { parseResourceManifest } from '../hooks/parseResourceManifest'
import {
  INVALID_REPO_URL_ERROR,
  INVALID_URL,
  MANIFEST_INVALID_SHORT_ERROR,
  REPO_NOT_FOUND_ERROR,
  REPO_NOT_SCRIPTURE_ERROR,
} from './common'
import { getScriptureObject, validateDcsUrl } from './ScriptureSettings'

const BIBLE_SUBJECTS = ['Bible', 'Aligned Bible', 'Greek New Testament', 'Hebrew Old Testament']
const DEFAULT_REF = 'master'
const CACHE_TIME = 60 * 60 * 1000 // 1 hr

/**
 * make sure that bookId or projectId are not embedded in link.
 *    For example in `ru_gl/ru/rsob/master/heb` the projectId heb is in the link and will override the
 *    projectId in the reference when we try to fetch later
 * @param {string} resourceLink
 * @return {string} - cleaned up resource link
 */
function cleanResourceLink(resourceLink) {
  return resourceLink?.split('/').slice(0, 4).join('/')
}

/**
 * parse the url of a repo, and get the server that has it
 * @param {string} repoUrl - web, git or ssh url
 * @return {{url: string, server: string}|null} null if this is not a url
 */
function parseRepoUrl(repoUrl) {
  let url = repoUrl?.trim() || ''

  // handle: `git@git.door43.org:unfoldingWord/en_ult.git`
  //    by mapping to https git fetch url (e.g. https://git.door43.org/unfoldingWord/en_ult.git)
  const sshMatch = url.match(/^(?:ssh:\/\/)?git@([^:/]+)[:/](.+)$/)

  if (sshMatch) {
    url = `https://${sshMatch[1]}/${sshMatch[2]}`
  }

  try {
    let { host } = new URL(url)

    if (!host) {
      return null
    }

    if (host === 'door43.org') { // handle link to d43 reader page (e.g. https://door43.org/u/unfoldingWord/en_ult/)
      host = 'git.' + host // redirect to git repo
    }
    return { url, server: 'https://' + host }
  } catch {
    return null
  }
}

/** get the owner and name of the repo in a url */
function getRepoPath(url) {
  const [owner, repo] = new URL(url).pathname.replace(/^\/u\//, '/').split('/').filter(Boolean)
  return { owner, repoName: repo?.replace(/\.git$/, '') }
}

/**
 * get the name of the default branch of a repo
 * @param {string} url
 * @param {string} server
 * @return {Promise<string|null>} null if it could not be determined
 */
async function getDefaultBranch(url, server) {
  const { owner, repoName } = getRepoPath(url)

  if (!owner || !repoName) {
    return null
  }

  try {
    const repoInfo = await get({
      url: `${server}/api/v1/repos/${owner}/${repoName}`,
      config: { server, skipNetworkCheck: true },
      noCache: true,
    })
    return repoInfo?.default_branch || null
  } catch (e) {
    console.warn(`getScriptureFromUrl - could not get default branch of ${owner}/${repoName}`, e?.message)
  }
  return null
}

/**
 * add the default branch of the repo to its url, unless the url already has a branch or tag
 * @param {string} url
 * @param {string} server
 * @param {string|null} defaultBranch
 * @return {string} the same url if the default branch is master or not known
 */
function addDefaultBranch(url, server, defaultBranch) {
  const hasRef = /\/(src|raw)\/(branch|tag)\//.test(url) || /[?&]ref=/.test(url)

  if (hasRef || !defaultBranch || defaultBranch === DEFAULT_REF) {
    return url
  }
  const { owner, repoName } = getRepoPath(url)
  return `${server}/${owner}/${repoName}/src/branch/${defaultBranch}`
}

/**
 * get the scripture that a repo url points to, after checking that it exists and is a bible. If the url doesn't have
 *    a branch or tag, it is the default branch of the repo.
 * @param {string} repoUrl - such as `https://git.door43.org/unfoldingWord/en_ult`
 * @param {object} options
 * @param {boolean} options.disableWordPopover
 * @param {string} options.originalLanguageOwner
 * @param {object} options.reference
 * @return {Promise<{scripture: object|null, error: string|null}>} scripture settings (see getScriptureObject) and
 *    isDefaultBranch (false if the default branch could not be determined), or the
 *    error message
 */
export async function getScriptureFromUrl(repoUrl, {
  disableWordPopover = undefined,
  originalLanguageOwner = undefined,
  reference = {},
} = {}) {
  const parsedUrl = parseRepoUrl(repoUrl)

  if (!parsedUrl) {
    return { scripture: null, error: INVALID_URL }
  }

  const { validUrl, validRepoPath } = validateDcsUrl(parsedUrl.url.replace('/u/', '/'))
  const { server } = parsedUrl
  const defaultBranch = validRepoPath ? await getDefaultBranch(parsedUrl.url, server) : null
  let resource = null

  try {
    resource = await core.resourceFromResourceLink({
      resourceLink: addDefaultBranch(parsedUrl.url, server, defaultBranch),
      reference,
      config: {
        server,
        cache: { maxAge: CACHE_TIME },
      },
    })
  } catch (e) {
    console.warn(`getScriptureFromUrl - could not load ${parsedUrl.url}`, e?.message)
  }

  if (!resource?.manifest) {
    console.warn(`getScriptureFromUrl - not found: ${parsedUrl.url}`)

    if (!validUrl) {
      return { scripture: null, error: INVALID_URL }
    }
    return { scripture: null, error: validRepoPath ? REPO_NOT_FOUND_ERROR : INVALID_REPO_URL_ERROR }
  }

  // @ts-ignore
  const { title, version, subject } = parseResourceManifest(resource)

  if (!BIBLE_SUBJECTS.includes(subject)) {
    console.warn(`getScriptureFromUrl - URL is not a scripture resource: ${parsedUrl.url}`)
    return { scripture: null, error: REPO_NOT_SCRIPTURE_ERROR }
  }

  if (!title || !version) {
    console.warn(`getScriptureFromUrl - error parsing manifest: ${parsedUrl.url}`)
    return { scripture: null, error: MANIFEST_INVALID_SHORT_ERROR }
  }

  const ref = resource.ref || DEFAULT_REF
  const scripture = getScriptureObject({
    disableWordPopover,
    languageId: resource.languageId,
    originalLanguageOwner,
    owner: resource.username,
    ref,
    resourceId: resource.resourceId,
    resourceLink: cleanResourceLink(resource.resourceLink),
    server,
    title,
  })
  return { scripture: { ...scripture, isDefaultBranch: ref === defaultBranch }, error: null }
}
