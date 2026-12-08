(() => {
  const dialog = document.querySelector(".image-preview");
  const viewport = dialog?.querySelector(".image-preview-viewport");
  const previewImage = viewport?.querySelector(".image-preview-image");
  const closeButton = dialog?.querySelector(".image-preview-close");
  const previousButton = dialog?.querySelector(".image-preview-prev");
  const nextButton = dialog?.querySelector(".image-preview-next");
  const caption = dialog?.querySelector(".image-preview-caption");
  const title = dialog?.querySelector(".image-preview-title");
  const description = dialog?.querySelector(".image-preview-description");
  const originalLink = dialog?.querySelector(".image-preview-original");
  if (!dialog || !viewport || !previewImage || !closeButton || !previousButton || !nextButton || !caption || !title || !description || !originalLink) return;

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

  // Zoom: the viewport keeps the fitted size and scrolls around an enlarged image.
  const MAX_ZOOM = 4;
  const isZoomed = () => dialog.classList.contains("is-zoomed");
  const zoomOut = () => {
    if (!isZoomed()) return;
    dialog.classList.remove("is-zoomed");
    viewport.style.removeProperty("width");
    viewport.style.removeProperty("height");
    previewImage.style.removeProperty("width");
    refit();
  };
  const zoomIn = (clientX, clientY) => {
    const box = previewImage.getBoundingClientRect();
    if (!box.width || !box.height) return;
    // Zoom to the image's full resolution, at least 2x and at most 4x.
    const scale = Math.min(MAX_ZOOM, Math.max(2, previewImage.naturalWidth / box.width));
    const fx = (clientX - box.left) / box.width;
    const fy = (clientY - box.top) / box.height;
    viewport.style.width = box.width + "px";
    viewport.style.height = box.height + "px";
    previewImage.style.width = box.width * scale + "px";
    dialog.classList.add("is-zoomed");
    // Keep the point that was tapped under the finger.
    viewport.scrollLeft = fx * box.width * scale - (clientX - box.left);
    viewport.scrollTop = fy * box.height * scale - (clientY - box.top);
  };

  const show = (index) => {
    zoomOut();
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
  window.addEventListener("resize", () => {
    zoomOut();
    refit();
  });

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      if (isZoomed()) return;
      event.preventDefault();
      step(event.key === "ArrowRight" ? 1 : -1);
    }
  });

  // On the image: a tap or click zooms in or out, a swipe steps through a carousel,
  // and a mouse drag pans while zoomed (touch pans by scrolling the viewport).
  let gesture = null;
  viewport.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop, moved: false, mouse: event.pointerType === "mouse" };
    if (gesture.mouse && isZoomed()) viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener("pointermove", (event) => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (Math.hypot(dx, dy) > 8) gesture.moved = true;
    if (gesture.mouse && isZoomed()) {
      viewport.scrollLeft = gesture.left - dx;
      viewport.scrollTop = gesture.top - dy;
    }
  });
  viewport.addEventListener("pointerup", (event) => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    const { moved } = gesture;
    gesture = null;
    if (!moved) {
      if (isZoomed()) zoomOut();
      else zoomIn(event.clientX, event.clientY);
    } else if (!isZoomed() && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      step(dx < 0 ? 1 : -1);
    }
  });
  viewport.addEventListener("pointercancel", () => { gesture = null; });

  dialog.addEventListener("close", () => {
    zoomOut();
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
