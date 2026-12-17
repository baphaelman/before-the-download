// Model only the two output routes used in the collection. No host device,
// file or operating-system interface is available to the guest.
export function routeOutput(screen, {printer = false, onPrint, onRun} = {}) {
  let paper = '', x = 0, printed = 0, printing = false;
  let command = null, control = null, next = '';
  function append(c) {
    if (paper.length >= 131072) throw Error('Paper preview is full. Try a shorter run.');
    paper += c;
    x = c === '\n' ? 0 : x+1;
  }
  function newline() {
    if (command !== null) {
      const value = command.toUpperCase().trim();
      command = null;
      if (printer && /^PR#\s*[0-7]$/.test(value)) printing = !value.endsWith('0');
      else if (onRun && /^RUN [A-Z][A-Z0-9.]{0,29}$/.test(value)) next = value.slice(4);
      else throw Error('Only the screen and a paper preview are available here');
    } else if (printing) append('\n');
    else screen.newline();
  }
  function write(text) {
    for (const c of text) {
      if (c === '\r' || c === '\n') newline();
      else if (command !== null) {
        if (command.length >= 40) throw Error('Unsupported device command');
        command += c;
      } else if (c === '\x04') command = '';
      else if (!printing) screen.write(c);
      else if (c === '\t') control = '';
      else if (control !== null) {
        // The printer card's 80N control sequence turns off screen echo.
        if (c === ' ') continue;
        control += c;
        if (!'80N'.startsWith(control)) throw Error('Unrecognized printer setting');
        if (control === '80N') control = null;
      } else if (c >= ' ' && c <= '~') append(c);
    }
  }
  return {
    ...screen, newline, write,
    column:()=>printing ? x : screen.column(),
    width:()=>printing ? 80 : screen.width(),
    returning:()=>!!next,
    flush() {
      if (printed !== paper.length) {
        printed = paper.length;
        onPrint?.(paper);
      }
      if (next) { const name = next; next = ''; onRun(name); }
    }
  };
}
