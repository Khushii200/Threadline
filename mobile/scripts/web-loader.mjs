// Adds an instant loading screen to the exported web page, shown while the app's JavaScript
// downloads (otherwise a first visit on a slow connection is a blank white page).
// React replaces the contents of #root when the app starts. Run after `expo export`.
import fs from 'node:fs';

const file = process.argv[2] ?? 'dist/index.html';
let html = fs.readFileSync(file, 'utf8');
const style = '<style id="threadline-loader">body{background:#FEF6EE;margin:0}#tl-loading{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#1A3C7B}#tl-loading b{font-size:28px}#tl-loading i{width:28px;height:28px;border:3px solid #E9DCC0;border-top-color:#1A3C7B;border-radius:50%;animation:tl-spin 0.9s linear infinite}#tl-loading span{font-size:14px;color:#4A5568}@keyframes tl-spin{to{transform:rotate(360deg)}}</style>';
const loader = '<div id="root"><div id="tl-loading" role="status"><b>Threadline</b><i></i><span>Loading…</span></div></div>';
if (!html.includes('<div id="root"></div>')) throw new Error('Could not find the empty #root element in ' + file);
html = html.replace('</head>', `${style}</head>`).replace('<div id="root"></div>', loader);
fs.writeFileSync(file, html);
console.log('Loading screen added to', file);
