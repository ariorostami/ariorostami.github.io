(() => {
  const dialog = document.querySelector(".image-preview");
  const previewImage = dialog?.querySelector(".image-preview-image");
  const closeButton = dialog?.querySelector(".image-preview-close");
  const previousButton = dialog?.querySelector(".image-preview-prev");
  const nextButton = dialog?.querySelector(".image-preview-next");
  const caption = dialog?.querySelector(".image-preview-caption");
  const title = dialog?.querySelector(".image-preview-title");
  const description = dialog?.querySelector(".image-preview-description");
  const originalLink = dialog?.querySelector(".image-preview-original");
  if (!dialog || !previewImage || !closeButton || !previousButton || !nextButton || !caption || !title || !description || !originalLink) return;

  // Links that open in the preview: a plain image link, opened with a plain left click.
  const isPreviewable = (link) => link instanceof HTMLAnchorElement && link.target !== "_blank" && !link.hasAttribute("download");

  let items = [];
  let current = 0;

  const captionFor = (link, image) => {
    const figcaption = link.closest("figure")?.querySelector("figcaption");
    if (!figcaption) return { heading: "", text: image.alt };
    const strong = figcaption.querySelector("strong");
    const rest = [...figcaption.querySelectorAll("span")].map((span) => span.textContent.trim()).filter(Boolean).join(" · ");
    return { heading: strong?.textContent.trim() ?? "", text: rest || (strong ? "" : figcaption.textContent.trim()) || image.alt };
  };

  // The image's height limit depends on the caption's height, so measure it after the content changes.
  const fitCaption = () => {
    dialog.style.setProperty("--caption-h", caption.offsetHeight + "px");
  };
  const refit = () => {
    if (!dialog.open) return;
    fitCaption();
    requestAnimationFrame(fitCaption);
  };

  const show = (index) => {
    current = index;
    const link = items[current];
    const image = link.querySelector("img");
    previewImage.src = image.currentSrc || image.src;
    previewImage.alt = image.alt;
    const { heading, text } = captionFor(link, image);
    title.textContent = heading;
    description.textContent = text;
    originalLink.href = link.href;
    previousButton.disabled = current === 0;
    nextButton.disabled = current === items.length - 1;
    refit();
  };

  const step = (direction) => {
    const target = current + direction;
    if (items.length < 2 || target < 0 || target >= items.length) return;
    show(target);
  };

  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const image = event.target.closest("a[href] img");
    if (!(image instanceof HTMLImageElement) || dialog.contains(image)) return;

    const sourceLink = image.closest("a[href]");
    if (!isPreviewable(sourceLink)) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();

    // Images in a carousel can be stepped through in the preview.
    const track = sourceLink.closest('[class*="-gallery-track"]');
    items = track ? [...track.querySelectorAll("a[href]")].filter((link) => isPreviewable(link) && link.querySelector("img")) : [sourceLink];
    const hasNav = items.length > 1;
    dialog.classList.toggle("has-nav", hasNav);
    previousButton.hidden = !hasNav;
    nextButton.hidden = !hasNav;

    dialog.showModal();
    dialog.focus();
    show(Math.max(0, items.indexOf(sourceLink)));
  });

  closeButton.addEventListener("click", () => dialog.close());
  previousButton.addEventListener("click", () => step(-1));
  nextButton.addEventListener("click", () => step(1));
  previewImage.addEventListener("load", refit);
  window.addEventListener("resize", refit);

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      step(event.key === "ArrowRight" ? 1 : -1);
    }
  });

  // Swipe left or right on the image to step through a carousel.
  let swipeStart = null;
  previewImage.addEventListener("pointerdown", (event) => {
    swipeStart = { x: event.clientX, y: event.clientY };
  });
  previewImage.addEventListener("pointerup", (event) => {
    if (!swipeStart) return;
    const dx = event.clientX - swipeStart.x;
    const dy = event.clientY - swipeStart.y;
    swipeStart = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
  });
  previewImage.addEventListener("pointercancel", () => { swipeStart = null; });

  dialog.addEventListener("close", () => {
    previewImage.removeAttribute("src");
    const returnTo = items[current];
    // Leave the carousel showing the image the visitor stopped on.
    if (returnTo?.isConnected) {
      returnTo.scrollIntoView({ block: "nearest", inline: "start" });
      returnTo.focus({ preventScroll: true });
    }
    items = [];
  });
})();
