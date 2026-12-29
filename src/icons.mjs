// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
const paths={
 image:'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 17l5-5 3 3 5-6 5 6M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
 panel:'M4 3.5h16a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 19V5A1.5 1.5 0 0 1 4 3.5ZM9 4v16',
 refresh:'M20 10a8.2 8.2 0 0 0-14-4L3 9m0-6v6h6M4 14a8.2 8.2 0 0 0 14 4l3-3m0 6v-6h-6',
 collapse:'m14.5 6-6 6 6 6',
 eye:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
 eyeOff:'M3 3 21 21M9 5q7-2 13 7l-3 4m-3 2Q9 22 2 12l4-5',
 undo:'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v1',
 redo:'m15 5 6 6-6 6m6-6H10a6 6 0 0 0-6 6v1',
 folder:'M3 18V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v1M3 18l2.5-6.5A2 2 0 0 1 7.4 10h13a1.5 1.5 0 0 1 1.4 2l-2.1 6.5A2 2 0 0 1 18 20H5a2 2 0 0 1-2-2Z',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
 box:'m12 2 9 5v10l-9 5-9-5V7Zm0 20V12L3 7m9 5 9-5',
 down:'m6 9 6 6 6-6',grid:'M3 3h18v18H3Zm6 0v18M15 3v18M3 9h18M3 15h18',
 perspective:'M3 4 21 8v8L3 20Zm5 1v14m6-12v10M3 12h18',
 focus:'M3 9V5a2 2 0 0 1 2-2h4m6 0h4a2 2 0 0 1 2 2v4m0 6v4a2 2 0 0 1-2 2h-4m-6 0H5a2 2 0 0 1-2-2v-4M9 9h6v6H9Z',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',close:'m6 6 12 12M18 6 6 18',
 layers:'m12 3 10 5-10 5L2 8ZM2 12l10 5 10-5M2 16l10 5 10-5',
 edit:'m4 16 12-12a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1Zm10-10 4 4',
 play:'m7 4 12 8-12 8Z', pause:'M8 5v14m8-14v14',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
 swap:'M3 7h17l-4-4M21 17H4l4 4',crop:'M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14',
 trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7',
 texture:'m12 2 9 5v10l-9 5-9-5V7Zm0 20V12L3 7m9 5 9-5m-13.5-2 9 5m-9 0 9-5M3 12l9 5 9-5',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4.5 2.6Q12 12.6 12 14m0 3v.1'
};
export function icon(key){
  const mouse={left:'M12 2Q5 2 5 10h7Z',right:'M12 2q7 0 7 8h-7Z',wheel:'M11 5h2v6h-2Z'};
  const path=mouse[key]?'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0ZM12 2v8M5 10h14':paths[key];
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/>'+(mouse[key]?'<path fill="currentColor" d="'+mouse[key]+'"/>':'')+'</svg>'
}
