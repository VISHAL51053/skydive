const KEY_CODES = Object.freeze({
  CTRL: 0x11, ALT: 0x12, SHIFT: 0x10, WIN: 0x5b, ENTER: 0x0d,
  TAB: 9, ESC: 0x1b, SPACE: 0x20, BACKSPACE: 8, DELETE: 0x2e,
  LEFT: 0x25, UP: 0x26, RIGHT: 0x27, DOWN: 0x28,
  HOME: 0x24, END: 0x23, PAGEUP: 0x21, PAGEDOWN: 0x22,
  ...Object.fromEntries(Array.from({length: 12}, (_, i) => [`F${i+1}`, 0x70+i])),
  ...Object.fromEntries('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('').map(k => [k, k.charCodeAt(0)]))
});
function validateAction(raw, frame) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid action');
  const action = structuredClone(raw);
  if (!['click','double_click','move','drag','scroll','type','keypress','wait','annotate'].includes(action.type)) throw new Error('Unsupported desktop action');
  const point = (x,y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x >= frame.width || y >= frame.height) throw new Error('Coordinates are outside the observed display');
    return [Math.round(frame.left + x * frame.nativeWidth/frame.width), Math.round(frame.top + y * frame.nativeHeight/frame.height)];
  };
  if (['click','double_click','move','drag','scroll','annotate'].includes(action.type)) {
    [action.x, action.y] = point(action.x,action.y);
  }
  if (action.type === 'drag') [action.toX,action.toY] = point(action.toX,action.toY);
  if (['click','double_click'].includes(action.type)) {
    action.button ??= 'left';
    if (!['left','right','middle'].includes(action.button)) throw new Error('Invalid mouse button');
  }
  if (action.type === 'type' && (typeof action.text !== 'string' || !action.text.length || action.text.length > 1000)) throw new Error('Type between 1 and 1000 characters per action');
  if (action.type === 'keypress') {
    if (!Array.isArray(action.keys) || action.keys.length < 1 || action.keys.length > 5) throw new Error('Invalid key combination');
    action.keys = action.keys.map(k => String(k).toUpperCase());
    if (action.keys.some(k => !Object.hasOwn(KEY_CODES,k))) throw new Error('Unsupported key');
    action.codes = action.keys.map(k => KEY_CODES[k]);
  }
  if (action.type === 'scroll' && (!Number.isInteger(action.amount) || Math.abs(action.amount)>10 || action.amount===0)) throw new Error('Scroll amount must be -10 to 10, excluding zero');
  if (action.type === 'wait' && (!Number.isInteger(action.ms) || action.ms<0 || action.ms>3000)) throw new Error('Wait must be between 0 and 3000ms');
  if (action.type === 'annotate' && (typeof action.text !== 'string' || action.text.length>160)) throw new Error('Annotation must be at most 160 characters');
  return action;
}
module.exports = { validateAction, KEY_CODES };
