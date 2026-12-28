const screenLink = document.querySelector(".screen");
const screenshot = screenLink.querySelector("img");
const views = document.querySelectorAll(".views a");
const demo = document.querySelector(".demo");
const dialog = document.querySelector("dialog");

// Keep native links for JS-free browsing, opening in another tab and zooming.
function plainClick(event) {
  return !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
}
for (const view of views) {
  view.addEventListener("click", event => {
    if (!plainClick(event)) return;
    event.preventDefault();
    for (const link of views) link.removeAttribute("aria-current");
    view.setAttribute("aria-current", "true");
    screenLink.href = screenshot.src = view.href;
    screenshot.alt = view.dataset.alt;
    document.querySelector("figcaption").textContent = view.dataset.caption;
  });
}

if (demo && dialog.showModal) {
  demo.addEventListener("click", event => {
    if (!plainClick(event)) return;
    event.preventDefault();
    const image = new Image();
    image.alt = document.querySelector("#demo-label").textContent;
    image.src = demo.href;
    dialog.append(image);
    dialog.showModal();
  });
  dialog.addEventListener("close", () => dialog.querySelector("img").remove());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
}
