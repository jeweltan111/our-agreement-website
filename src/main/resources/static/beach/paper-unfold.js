/* Resolves after both rolled edges have travelled off the screen. */
function openParchment(parent, origin) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const layer = document.createElement('div');
  layer.className = 'paper-unfold';
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML = '<div class="paper-unfold-sheet"><div class="paper-unfold-face"></div><i class="paper-unfold-roll"></i><i class="paper-unfold-roll lower"></i></div>';
  const bounds = origin.getBoundingClientRect();
  layer.style.setProperty('--paper-x', bounds.left + bounds.width / 2 - innerWidth / 2 + 'px');
  layer.style.setProperty('--paper-y', bounds.top + bounds.height / 2 - innerHeight / 2 + 'px');
  parent.append(layer);
  const opened = Promise.allSettled(layer.getAnimations({subtree:true}).map(animation => animation.finished));
  return {
    opened,
    async reveal() {
      if (layer.isConnected && !reduced.matches) {
        const fade = layer.animate([{opacity:1}, {opacity:0}], {duration:280, easing:'ease-out', fill:'forwards'});
        await fade.finished.catch(() => {});
      }
      layer.remove();
    },
    remove() { layer.remove(); }
  };
}
