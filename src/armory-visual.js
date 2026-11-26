const weapons = {
  sword: ['WeaponSword', 'SwordBase', 'SwordTip'],
  axe: ['WeaponAxe', 'AxeBase', 'AxeTip'],
  glaive: ['WeaponGlaive', 'GlaiveBase', 'GlaiveTip']
};

const wardrobe = {
  knight: ['KnightHelm', 'KnightMantle'],
  lighter: ['LighterHood', 'LighterMantle']
};

function selectPart(root, name, selected) {
  const part = root.getObjectByName(name);
  if (!part) return;
  part.visible = selected;
  // The GLB's exchange pose presents only the default knight in generic viewers.
  // Restore the selected alternate piece to its authored modelling scale.
  part.scale.setScalar(selected ? 1 : 0.000001);
}

function attachAnchor(root, name, socketName) {
  const anchor = root.getObjectByName(name);
  const socket = root.getObjectByName(socketName);
  if (!anchor || !socket) return;
  socket.add(anchor);
  anchor.position.set(0, 0, 0);
  anchor.quaternion.identity();
  anchor.scale.setScalar(1);
}

/** Apply to an already-cloned hero. Existing blade-trail references stay live. */
export function equipHeroModel(root, weaponId = 'sword', vocationId = 'knight') {
  const weapon = Object.hasOwn(weapons, weaponId) ? weaponId : 'sword';
  const vocation = Object.hasOwn(wardrobe, vocationId) ? vocationId : 'knight';
  for (const [id, [name]] of Object.entries(weapons)) {
    selectPart(root, name, id === weapon);
  }
  for (const [id, parts] of Object.entries(wardrobe)) {
    for (const name of parts) selectPart(root, name, id === vocation);
  }
  const [, base, tip] = weapons[weapon];
  attachAnchor(root, 'BladeBase', base);
  attachAnchor(root, 'BladeTip', tip);
  root.updateWorldMatrix(true, true);
}
