// Colours that JavaScript needs (map strokes, legs, friends). Everything else lives as CSS tokens in index.css.
// The app is set at night, so transit colours are the official line hues lifted to read as light on dark.

const LINE: Record<string, string> = { RED: '#ff5a66', BLUE: '#45b0ff', GREEN: '#3fe08f' };

/** "RED", "C1_RED" → the night version of that line's colour; anything else keeps its fallback. */
export function lineColor(id: string | undefined, fallback = '#9db1b5') {
  return LINE[id?.split('_').pop()?.toUpperCase() ?? ''] ?? fallback;
}

export const MODE_COLOR = { walk: '#a9bcc0', auto: '#ffd257', cab: '#e6eef0', bus: '#ff9f45', mmts: '#b99bff', metro: '#ff5a66' } as const;

export const SEARCH_COLOR = { settled: '#ffb547', frontier: '#b99bff', current: '#ffffff' } as const;
export const START = '#3fe08f', END = '#ff5a66', NIGHT = '#081014';
