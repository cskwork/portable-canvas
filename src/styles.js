export const css = `
:host { font: 0.875rem/1.45 system-ui, sans-serif; color: #171c1d; word-break: keep-all; overflow-wrap: break-word; text-align: left; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
button, input { font: inherit; color: inherit; }
button { position: relative; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; min-width: 44px; min-height: 44px; padding: 0; border: 0; background: transparent; cursor: pointer; }
button:hover { background: #f2f6f5; }
button:focus-visible, input:focus-visible { outline: 2px solid #226ad6; outline-offset: -2px; }
button[aria-disabled=true] { cursor: default; background: transparent; }
button[aria-disabled=true] > * { opacity: 0.3; }

.toggle { position: absolute; right: 20px; bottom: calc(16px + env(safe-area-inset-bottom, 0px)); width: 48px; height: 48px; background: white; border: 1px solid #e1e9e8; border-radius: 50%; box-shadow: 0 3px 15px #57878c24; pointer-events: auto; }
.controls { position: absolute; bottom: calc(16px + env(safe-area-inset-bottom, 0px)); left: 50%; transform: translateX(-50%); display: flex; overflow-x: auto; max-width: calc(100% - 16px); padding: 3px 5px; background: #fff; border: 1px solid #e4eeee; border-radius: 12px; box-shadow: 0 3px 16px #57878c20; pointer-events: auto; scrollbar-width: thin; }
.controls button { width: 44px; border-radius: 8px; }
.controls button[aria-pressed=true]::after { content: ""; position: absolute; bottom: 3px; left: 12px; right: 12px; height: 3px; border-radius: 2px; background: #f5df00; }
.controls [data-action=close] { position: sticky; right: 0; background: white; }

.panel { position: absolute; bottom: calc(78px + env(safe-area-inset-bottom, 0px)); left: 50%; transform: translateX(-50%); width: 344px; max-width: calc(100% - 24px); max-height: calc(100dvh - 94px - env(safe-area-inset-bottom, 0px)); overflow: auto; overscroll-behavior: contain; padding: 10px 16px 12px; background: white; border: 1px solid #e4eeee; border-radius: 17px; box-shadow: 0 5px 24px #4a858d26; pointer-events: auto; }
.panel header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.panel h2 { margin: 0; font-size: 1rem; }
.panel header button { margin-right: -10px; border-radius: 8px; }
.setting { margin: 4px 0 8px; }
.setting label { display: flex; justify-content: space-between; font-variant-numeric: tabular-nums; }
.setting input { display: block; width: 100%; height: 44px; margin: 0; cursor: pointer; appearance: none; background: transparent; }
.setting input::-webkit-slider-runnable-track { height: 4px; border-radius: 8px; background: linear-gradient(to right, #ffe900 var(--fill), #e5eeee var(--fill)); }
.setting input::-webkit-slider-thumb { appearance: none; width: 19px; height: 19px; border-radius: 50%; background: #ffe900; margin-top: -7.5px; }
.setting input::-moz-range-track { height: 4px; background: #e5eeee; }
.setting input::-moz-range-progress { height: 4px; background: #ffe900; }
.setting input::-moz-range-thumb { border: 0; background: #ffe900; width: 19px; height: 19px; border-radius: 50%; }
.setting.opacity input::-webkit-slider-runnable-track { height: 18px; background: linear-gradient(to right, transparent, #172125), repeating-conic-gradient(#9cacaf 0% 25%, white 0% 50%) 0 / 8px 8px; }
.setting.opacity input::-webkit-slider-thumb { margin-top: 0; background: #111; border: 2px solid white; box-shadow: 0 0 0 1px #516061; }

.palette { display: flex; justify-content: space-between; margin: 0 -10px; overflow-x: auto; }
.swatch span { width: 21px; height: 21px; border-radius: 50%; background: var(--color); }
.swatch[aria-pressed=true] span { outline: 1.5px solid #171c1d; outline-offset: 3px; }
.custom { position: relative; display: flex; align-items: center; justify-content: center; width: 44px; min-width: 44px; height: 44px; }
.custom span { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red); }
.custom span::after { content: "+"; width: 17px; height: 17px; border-radius: 50%; background: white; text-align: center; font-size: 0.9375rem; line-height: 16px; }
.custom.selected span { outline: 1.5px solid #171c1d; outline-offset: 2px; }
.custom.selected span::after { content: ""; background: var(--color); }
.custom input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.custom:focus-within { outline: 2px solid #226ad6; outline-offset: -2px; border-radius: 8px; }

.options { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 10px 0 4px; }
.option { gap: 6px; padding: 0 10px; border: 1px solid #d5e0df; border-radius: 10px; }
.option svg { width: 20px; height: 20px; }
.option[aria-pressed=true] { border-color: #171c1d; background: #fffbd1; }
.option[data-action=clear] { grid-column: 1 / -1; }

.status { position: absolute; top: calc(12px + env(safe-area-inset-top, 0px)); left: 50%; transform: translateX(-50%); display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4px 8px; width: max-content; max-width: min(460px, calc(100% - 24px)); padding: 8px 14px; border: 1px solid #e4eeee; border-radius: 10px; background: #fffffff2; pointer-events: none; }
.status-text::before { content: ""; display: inline-block; width: 8px; height: 8px; margin-right: 8px; border-radius: 50%; background: #e8b500; }
.status[data-state=saved] .status-text::before { background: #2f8f5b; }
.status[data-state$=failed], .status[data-state$=limit] { border-color: #d9a79c; background: #fff; box-shadow: 0 5px 24px #4a858d26; pointer-events: auto; }
.status[data-state$=failed] .status-text::before, .status[data-state$=limit] .status-text::before { background: #c0391f; }
.status-action { padding: 0 14px; border: 1px solid #b9c6c5; border-radius: 8px; font-weight: 600; }

@media (max-width: 700px) {
  .status { top: calc(80px + env(safe-area-inset-top, 0px)); }
  .controls { left: 8px; transform: none; width: calc(100% - 16px); }
}
@media (max-height: 450px) {
  .status { top: 8px; }
  .panel header { margin-bottom: 0; }
  .setting { margin-bottom: 0; }
}
`;
