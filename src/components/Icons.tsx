/* Toolbar icons (stroke icons, 20×20). */
const P: Record<string, string> = {
  new: 'M11.25 2.75H6a2 2 0 0 0-2 2v10.5a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7.5z M11.25 2.75V6.5a1 1 0 0 0 1 1H16',
  open: 'M2.75 5.75A1.75 1.75 0 0 1 4.5 4h3.2a1 1 0 0 1 .8.4l1.1 1.35h5.9a1.75 1.75 0 0 1 1.75 1.75v7.25a1.75 1.75 0 0 1-1.75 1.75H4.5a1.75 1.75 0 0 1-1.75-1.75z M2.75 8.5h14.5',
  save: 'M4.75 3.25h8.4a1 1 0 0 1 .7.3l2.6 2.6a1 1 0 0 1 .3.7v8.4a2 2 0 0 1-2 2H4.75a2 2 0 0 1-2-2V5.25a2 2 0 0 1 2-2z M6.75 3.25V6a.75.75 0 0 0 .75.75h4a.75.75 0 0 0 .75-.75V3.25 M5.75 17.25v-4a1 1 0 0 1 1-1h6.5a1 1 0 0 1 1 1v4',
  // a magic wand with sparkles
  assist: 'M3 17l9.5-9.5 M10.5 7.5l2 2 M15 2.5v4 M13 4.5h4 M17 9.5v2.5 M15.75 10.75h2.5 M8 2.5v2.5 M6.75 3.75h2.5',
  update: 'M16 10a6 6 0 1 1-2-4.5 M16 3v4h-4',
  align: 'M3 5h14 M3 9h10 M3 13h14 M3 17h10',
  // a text cursor beside one swara line and its lyric line
  alignLine: 'M3 6v8 M6.5 8h10.5 M6.5 12h8',
  install: 'M10 3v9 M6.5 8.5l3.5 3.5 3.5-3.5 M4 14v3h12v-3',
  letters: 'M2.5 16l4.5-12 4.5 12 M4.2 11.5h5.6 M13.5 8.5h4 M13.5 12h4 M13.5 15.5h4',
  photo: 'M2.5 6h3l1.5-2h6l1.5 2h3v10h-15z M10 13.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  // a viewfinder around lines of text (photos and PDFs)
  scan: 'M3 7V5.5A2.5 2.5 0 0 1 5.5 3H7 M13 3h1.5A2.5 2.5 0 0 1 17 5.5V7 M17 13v1.5a2.5 2.5 0 0 1-2.5 2.5H13 M7 17H5.5A2.5 2.5 0 0 1 3 14.5V13 M6.5 7.5h7 M6.5 10h7 M6.5 12.5h4.5',
  examples: 'M11.25 2.75H6a2 2 0 0 0-2 2v10.5a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7.5z M11.25 2.75V6.5a1 1 0 0 0 1 1H16 M7.25 10.25h5.5 M7.25 12.75h5.5 M7.25 15.25h3',
  share: 'M8 12l4-4 M7 9L5 11a3 3 0 0 0 4 4l2-2 M13 11l2-2a3 3 0 0 0-4-4L9 7',
  help: 'M3 4h5a2 2 0 0 1 2 2v11a2 2 0 0 0-2-2H3z M17 4h-5a2 2 0 0 0-2 2v11a2 2 0 0 1 2-2h5z',
  pdf: 'M11.25 2.75H6a2 2 0 0 0-2 2v10.5a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7.5z M11.25 2.75V6.5a1 1 0 0 0 1 1H16 M10 10v4.5 M7.75 12.25h4.5',
  print: 'M5 8V3h10v5 M5 14H3V8h14v6h-2 M5 12h10v6H5z',
  rotate: 'M15 9a5 5 0 1 0-1.5 4 M15 4v5h-5',
  trash: 'M4 6h12 M8 6V4h4v2 M6 6l1 11h6l1-11',
  sidebyside: 'M3 4h14v12H3z M10 4v12',
  stacked: 'M3 4h14v12H3z M3 10h14',
  warn: 'M10 3l8 14H2z M10 8v4 M10 14.5v.5',
  tour: 'M10 2.5a7.5 7.5 0 1 0 0 15a7.5 7.5 0 0 0 0-15z M12.9 7.1l-1.7 4.1l-4.1 1.7l1.7-4.1z',
  check: 'M4 10.5l4 4 8-9',
  copy: 'M7 7V4.5A1.5 1.5 0 0 1 8.5 3h7A1.5 1.5 0 0 1 17 4.5v7a1.5 1.5 0 0 1-1.5 1.5H13 M4.5 7h7A1.5 1.5 0 0 1 13 8.5v7a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 15.5v-7A1.5 1.5 0 0 1 4.5 7z',
  history: 'M3.5 10a6.5 6.5 0 1 0 2-4.7 M3 3v3.5h3.5 M10 6.5V10l2.5 2',
  // a speech bubble
  feedback: 'M4 4.5h12a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 3v-3H4A1.5 1.5 0 0 1 2.5 13V6A1.5 1.5 0 0 1 4 4.5z',
  more: 'M4.5 10h.01 M10 10h.01 M15.5 10h.01',
  zoomin: 'M8.5 15a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z M13.2 13.2L18 18 M8.5 6v5 M6 8.5h5',
  zoomout: 'M8.5 15a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z M13.2 13.2L18 18 M6 8.5h5',
  fit: 'M3 7V3h4 M13 3h4v4 M17 13v4h-4 M7 17H3v-4',
  settings: 'M10 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z M10 2v2 M10 16v2 M2 10h2 M16 10h2 M4.3 4.3l1.4 1.4 M14.3 14.3l1.4 1.4 M4.3 15.7l1.4-1.4 M14.3 5.7l1.4-1.4',
};

export function Icon({ name }: { name: keyof typeof P | string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={"ico ico-" + name}>
      <path d={P[name] || ''} />
    </svg>
  );
}
