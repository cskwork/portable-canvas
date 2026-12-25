// Interface text. `onStatus` always reports the English text plus a state, so
// hosts never depend on the language shown to the reader.
export const TEXT = {
  en: {
    pen: "Pen",
    fountain: "Fountain pen",
    highlighter: "Highlighter",
    eraser: "Eraser",
    undo: "Undo",
    redo: "Redo",
    image: "Save as image",
    inkImage: "Save ink as image",
    close: "Close drawing",
    toggle: "Start drawing",
    toolbar: "Drawing tools",
    surface: "Drawing surface",
    settings: "Tool settings",
    closeSettings: "Close settings",
    width: "Width",
    widthLabel: "Stroke width",
    sensitivity: "Pressure sensitivity",
    sensitivityLabel: "Pressure sensitivity",
    opacity: "Opacity",
    opacityLabel: "Opacity",
    color: "Color",
    colorButton: "Color",
    customColor: "Ink color",
    swatches: [
      "Black ink",
      "Blue ink",
      "Red ink",
      "Yellow ink",
      "Lime ink",
      "Purple ink",
    ],
    input: "Block fingers",
    allowFingers: "Draw with fingers or mouse",
    straight: "Straight lines",
    clear: "Erase everything",
    retry: "Try again",
    backup: "Download backup",
    latest: "Open the other version",
    hints: {
      scroll: "Slide two fingers to move the page.",
      penOnly: "Only a stylus draws now.",
      imageSaved: "Saved an image of the ink. The page itself is not in it.",
      noInk: "There is nothing to save yet. Draw something first.",
      imageFailed: "The image could not be created.",
    },
  },
  ko: {
    pen: "펜",
    fountain: "만년필",
    highlighter: "형광펜",
    eraser: "지우개",
    undo: "되돌리기",
    redo: "다시 실행",
    image: "이미지로 저장",
    inkImage: "필기만 이미지로 저장",
    close: "그리기 닫기",
    toggle: "그리기 시작",
    toolbar: "그리기 도구",
    surface: "그리는 영역",
    settings: "도구 설정",
    closeSettings: "설정 닫기",
    width: "두께",
    widthLabel: "선 두께",
    sensitivity: "압력 민감도",
    sensitivityLabel: "압력 민감도",
    opacity: "불투명도",
    opacityLabel: "불투명도",
    color: "색상",
    colorButton: "색상",
    customColor: "직접 고른 색상",
    swatches: ["검정", "파랑", "빨강", "노랑", "연두", "보라"],
    input: "손가락 입력 막기",
    allowFingers: "손가락·마우스로 그리기",
    straight: "직선으로 긋기",
    clear: "모두 지우기",
    retry: "다시 시도",
    backup: "백업 내려받기",
    latest: "다른 창의 그림 열기",
    hints: {
      scroll: "두 손가락으로 밀면 화면이 움직입니다.",
      penOnly: "지금은 스타일러스로만 그려집니다.",
      imageSaved: "필기만 이미지로 저장했습니다. 페이지의 글은 담기지 않습니다.",
      noInk: "아직 그린 내용이 없습니다. 먼저 그려 보세요.",
      imageFailed: "이미지를 만들지 못했습니다.",
    },
  },
};

const KO_STATUS = {
  opening: "저장된 그림을 여는 중",
  saved: "자동 저장됨",
  dirty: "저장 전",
  saving: "저장 중",
  "load-failed":
    "저장된 그림을 열지 못했습니다. 지금 그린 내용은 백업으로 내려받아 두세요.",
  "save-failed":
    "저장하지 못했습니다. 브라우저 저장 공간을 확인한 뒤 다시 시도하거나 백업을 내려받아 주세요.",
  conflict:
    "다른 창에서 이 그림을 먼저 바꿔서 저장하지 않았습니다. 백업을 내려받거나 다른 창의 그림을 열어 주세요.",
  budget:
    "그림이 저장 한도보다 커서 저장하지 못했습니다. 백업을 내려받거나 한도를 늘려 주세요.",
  "stroke-limit":
    "한 페이지에 그릴 수 있는 획 수를 모두 사용했습니다. 백업을 내려받고 새 페이지에서 이어 주세요.",
  "point-limit":
    "한 페이지에 그릴 수 있는 분량을 모두 사용했습니다. 백업을 내려받고 새 페이지에서 이어 주세요.",
  "settings-failed": "도구 설정을 저장하지 못했습니다.",
};

/** Uses the host's choice, then the page's declared language. */
export function resolveLocale(locale, pageLanguage = "") {
  if (locale in TEXT) return locale;
  return /^ko\b/i.test(pageLanguage) ? "ko" : "en";
}

export function statusText(locale, english, { state, reason } = {}) {
  if (locale !== "ko") return english;
  return KO_STATUS[reason] ?? KO_STATUS[state] ?? english;
}
