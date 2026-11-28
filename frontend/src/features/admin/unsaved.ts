// Lets the top bar's event switcher know that the wizard has unsaved room changes.
export const unsaved = { rooms: false };

export const mayDiscard = () =>
  !unsaved.rooms || window.confirm("Discard unsaved room changes?");
