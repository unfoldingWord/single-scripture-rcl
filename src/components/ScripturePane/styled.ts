import styled from 'styled-components'

export const Container = styled.div`
padding: 0 .5em;
@font-face {
  font-family: "Noto Sans";
  font-weight: 300;
  src: url("../../../static/NotoSans-Regular.ttf");
}

@font-face {
  font-family: "Noto Sans";
  font-weight: 600;
  src: url("../../../static/NotoSans-Bold.ttf");
}

`
export const Title = styled.div`
  font-family: Noto Sans;
  font-size: 16px;
  font-weight: bold;
  max-width: 100%;
  color: #424242;
  letter-spacing: 0ch;
  line-height: 14px;
`

export const Subtitle = styled.div`
  font-family: Noto Sans;
  font-size: 12px;
  font-weight: normal;
  max-width: 100%;
  color: #666666;
  letter-spacing: 0ch;
  line-height: 14px;
  margin-top: 2px;
`

export const Content = styled.span`
  font-size: 16px;
  letter-spacing: 0.25px;
  font-family: Noto Sans;
  font-weight: normal;
  line-height: 20px;
`

export const EmptyContent = styled.span`
  font-size: 16px;
  letter-spacing: 0.25px;
  font-family: Noto Sans;
  font-weight: normal;
  line-height: 20px;
  background-color: lightgray;
`

export const ChapterVerse = styled.span`
  font-size: 12px;
`
