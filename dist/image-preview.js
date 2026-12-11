(() => {
  const dialog = document.querySelector(".image-preview");
  const panel = dialog?.querySelector(".image-preview-panel");
  const viewport = dialog?.querySelector(".image-preview-viewport");
  const previewImage = viewport?.querySelector(".image-preview-image");
  const closeButton = dialog?.querySelector(".image-preview-close");
  const previousButton = dialog?.querySelector(".image-preview-prev");
  const nextButton = dialog?.querySelector(".image-preview-next");
  const caption = dialog?.querySelector(".image-preview-caption");
  const title = dialog?.querySelector(".image-preview-title");
  const description = dialog?.querySelector(".image-preview-description");
  const originalLink = dialog?.querySelector(".image-preview-original");
  if (!dialog || !panel || !viewport || !previewImage || !closeButton || !previousButton || !nextButton || !caption || !title || !description || !originalLink) return;

  // Links that open in the preview: a plain image link, opened with a plain left click.
  const isPreviewable = (link) => link instanceof HTMLAnchorElement && link.target !== "_blank" && !link.hasAttribute("download");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // The neighbouring images sit either side of the current one, so a swipe reveals them.
  const makeNeighbour = () => {
    const image = document.createElement("img");
    image.className = "image-preview-image image-preview-neighbour";
    image.alt = "";
    image.setAttribute("aria-hidden", "true");
    image.draggable = false;
    image.hidden = true;
    viewport.append(image);
    return image;
  };
  const neighbours = { [-1]: makeNeighbour(), [1]: makeNeighbour() };

  let items = [];
  let current = 0;
  let sliding = false;

  const sourceOf = (index) => {
    const image = items[index]?.querySelector("img");
    return image ? image.currentSrc || image.src : "";
  };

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

  // Zoom: the image keeps its fitted size in the layout and is scaled and moved with a transform,
  // so pinching, panning and tapping all work on the same state. Zoomed in, it may grow past its
  // fitted box into all the free space of the viewer: between the close button and the caption,
  // and across the full width (beside the arrows on wider screens).
  const MAX_ZOOM = 4;
  let zoom = { scale: 1, x: 0, y: 0 };
  const isZoomed = () => zoom.scale > 1;
  const fittedSize = () => ({ width: previewImage.offsetWidth, height: previewImage.offsetHeight });
  const stageBounds = () => {
    const panelBox = panel.getBoundingClientRect();
    const box = viewport.getBoundingClientRect();
    let left = panelBox.left + panel.clientLeft;
    let right = panelBox.right - panel.clientLeft;
    for (const button of [previousButton, nextButton]) {
      if (button.hidden) continue;
      const b = button.getBoundingClientRect();
      // Only arrows beside the image (not below it) narrow the space.
      if (b.bottom <= box.top || b.top >= box.bottom) continue;
      if (b.right <= box.left + 1) left = Math.max(left, b.right);
      else if (b.left >= box.right - 1) right = Math.min(right, b.left);
    }
    const top = Math.min(box.top, closeButton.getBoundingClientRect().bottom);
    const bottom = Math.max(box.bottom, caption.getBoundingClientRect().top);
    return { box, left: Math.min(left, box.left), right: Math.max(right, box.right), top, bottom };
  };
  // Keep the enlarged image covering the free space, or centred in it while it is still smaller.
  const clampAxis = (offset, size, start, end, origin) => {
    const free = end - start;
    if (size <= free) return start - origin + (free - size) / 2;
    return Math.min(start - origin, Math.max(end - origin - size, offset));
  };
  const clampZoom = (scale, x, y) => {
    const { width, height } = fittedSize();
    scale = Math.min(MAX_ZOOM, Math.max(1, scale));
    if (scale === 1) return { scale, x: 0, y: 0 };
    const { box, left, right, top, bottom } = stageBounds();
    return {
      scale,
      x: clampAxis(x, width * scale, left, right, box.left),
      y: clampAxis(y, height * scale, top, bottom, box.top),
    };
  };
  const applyZoom = (next, animate = false) => {
    zoom = next;
    previewImage.style.transition = animate && !reducedMotion.matches ? "transform 200ms ease-out" : "";
    previewImage.style.transform = isZoomed() ? `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})` : "";
    if (isZoomed()) {
      // Show the image across the free space and clip it at that space's edges.
      const { box, left, right, top, bottom } = stageBounds();
      viewport.style.clipPath = `inset(${top - box.top}px ${box.right - right}px ${box.bottom - bottom}px ${left - box.left}px)`;
    } else if (!animate || reducedMotion.matches) {
      viewport.style.removeProperty("clip-path");
    } else {
      // Keep the wider clip while the zoom-out animation shrinks the image back into its box.
      afterTransition(previewImage, () => { if (!isZoomed()) viewport.style.removeProperty("clip-path"); });
    }
    dialog.classList.toggle("is-zoomed", isZoomed());
  };
  const zoomOut = (animate = false) => applyZoom({ scale: 1, x: 0, y: 0 }, animate);
  // Scale to `scale` so the image point that was under `origin` (at zoom `from`) ends up under (clientX, clientY).
  const zoomAround = (scale, clientX, clientY, from = zoom, origin = { x: clientX, y: clientY }) => {
    // Limit the scale first, so pinching past the maximum holds the image still instead of shifting it.
    scale = Math.min(MAX_ZOOM, Math.max(1, scale));
    const box = viewport.getBoundingClientRect();
    const contentX = (origin.x - box.left - from.x) / from.scale;
    const contentY = (origin.y - box.top - from.y) / from.scale;
    return clampZoom(scale, clientX - box.left - contentX * scale, clientY - box.top - contentY * scale);
  };
  const toggleZoom = (clientX, clientY) => {
    if (isZoomed()) return zoomOut(true);
    const { width } = fittedSize();
    if (!width) return;
    // Zoom to the image's full resolution, at least 2x and at most 4x.
    const scale = Math.min(MAX_ZOOM, Math.max(2, previewImage.naturalWidth / width));
    applyZoom(zoomAround(scale, clientX, clientY), true);
  };

  // Swiping: the current image and its neighbours move together as one strip.
  const GAP = 16;
  const offsetFor = (direction) => {
    const panelWidth = panel.clientWidth;
    // A page width away, and never close enough for a wide neighbour to show at rest.
    return direction * Math.max(panelWidth + GAP, panelWidth / 2 + neighbours[direction].offsetWidth / 2 + GAP);
  };
  const placeNeighbours = () => {
    for (const direction of [-1, 1]) {
      const neighbour = neighbours[direction];
      const src = sourceOf(current + direction);
      if (dialog.open && src) {
        if (neighbour.getAttribute("src") !== src) neighbour.src = src;
        neighbour.hidden = false;
        neighbour.style.transform = `translate(calc(-50% + ${offsetFor(direction)}px), -50%)`;
      } else {
        neighbour.removeAttribute("src");
        neighbour.hidden = true;
      }
    }
  };
  const setStrip = (dx, animate = false) => {
    viewport.style.transition = animate && !reducedMotion.matches ? "transform 240ms cubic-bezier(0.2, 0.8, 0.2, 1)" : "";
    viewport.style.transform = dx ? `translateX(${dx}px)` : "";
  };
  const afterTransition = (element, callback) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      element.removeEventListener("transitionend", finish);
      callback();
    };
    element.addEventListener("transitionend", finish);
    setTimeout(finish, 320);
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
    placeNeighbours();
  };

  // Slide the strip until the neighbour is centred, then make it the current image.
  const slideTo = (direction) => {
    if (sliding) return;
    const target = current + direction;
    if (items.length < 2 || target < 0 || target >= items.length) {
      setStrip(0, true);
      return;
    }
    if (reducedMotion.matches) {
      setStrip(0);
      show(target);
      return;
    }
    sliding = true;
    zoomOut();
    placeNeighbours();
    setStrip(-offsetFor(direction), true);
    afterTransition(viewport, async () => {
      // Swap the picture only once it has decoded, so the strip never shows a blank frame.
      const next = new Image();
      next.src = sourceOf(target);
      try { await next.decode(); } catch { /* show it anyway */ }
      if (!dialog.open) return;
      setStrip(0);
      show(target);
      sliding = false;
    });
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
  previousButton.addEventListener("click", () => slideTo(-1));
  nextButton.addEventListener("click", () => slideTo(1));
  previewImage.addEventListener("load", () => {
    refit();
    placeNeighbours();
  });
  for (const direction of [-1, 1]) neighbours[direction].addEventListener("load", placeNeighbours);
  window.addEventListener("resize", () => {
    zoomOut();
    refit();
    placeNeighbours();
  });

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      if (isZoomed()) return;
      event.preventDefault();
      slideTo(event.key === "ArrowRight" ? 1 : -1);
    }
  });

  // Gestures on the image:
  // - a tap or click zooms in or out at that point;
  // - two fingers pinch to zoom around the point between them;
  // - one finger or a mouse drag pans while zoomed;
  // - otherwise a horizontal drag moves the strip and reveals the next or previous image.
  const pointers = new Map();
  let gesture = null;
  const midpoint = () => {
    const [a, b] = [...pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
  };

  viewport.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (sliding) return;
    try { viewport.setPointerCapture(event.pointerId); } catch { /* not a live pointer */ }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      gesture = { type: "pinch", start: midpoint(), from: { ...zoom } };
      setStrip(0);
    } else if (pointers.size === 1) {
      gesture = { type: "pending", x: event.clientX, y: event.clientY, from: { ...zoom }, samples: [{ x: event.clientX, t: event.timeStamp }] };
    }
  });

  viewport.addEventListener("pointermove", (event) => {
    if (!pointers.has(event.pointerId) || !gesture) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (gesture.type === "pinch") {
      if (pointers.size < 2) return;
      const mid = midpoint();
      const scale = gesture.from.scale * (mid.distance / Math.max(1, gesture.start.distance));
      applyZoom(zoomAround(scale, mid.x, mid.y, gesture.from, gesture.start));
      return;
    }

    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (gesture.type === "pending") {
      if (Math.hypot(dx, dy) < 8) return;
      gesture.type = isZoomed() ? "pan" : "swipe";
    }
    if (gesture.type === "pan") {
      applyZoom(clampZoom(zoom.scale, gesture.from.x + dx, gesture.from.y + dy));
    } else if (gesture.type === "swipe") {
      gesture.samples.push({ x: event.clientX, t: event.timeStamp });
      if (gesture.samples.length > 5) gesture.samples.shift();
      // Resist past the first and last image.
      const atEdge = (dx > 0 && current === 0) || (dx < 0 && current === items.length - 1);
      setStrip(atEdge ? dx * 0.3 : dx);
    }
  });

  const endPointer = (event) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    if (!gesture) return;

    if (gesture.type === "pinch") {
      if (pointers.size === 1) {
        // One finger lifted: carry on panning with the other.
        const [rest] = pointers.values();
        gesture = { type: "pan", x: rest.x, y: rest.y, from: { ...zoom }, samples: [] };
      } else if (pointers.size === 0) {
        gesture = null;
        if (zoom.scale < 1.05) zoomOut(true);
      }
      return;
    }

    if (pointers.size > 0) return;
    const finished = gesture;
    gesture = null;
    if (event.type === "pointercancel") {
      setStrip(0, true);
      return;
    }

    if (finished.type === "pending") {
      toggleZoom(event.clientX, event.clientY);
    } else if (finished.type === "swipe") {
      const dx = event.clientX - finished.x;
      // A flick is judged on the last 100 ms of movement, so a drag that stopped before lifting is not one.
      const recent = [...finished.samples, { x: event.clientX, t: event.timeStamp }].filter((sample) => event.timeStamp - sample.t <= 100);
      const first = recent[0];
      const last = recent[recent.length - 1];
      const velocity = recent.length > 1 && last.t - first.t > 10 ? (last.x - first.x) / (last.t - first.t) : 0;
      const far = Math.abs(dx) > panel.clientWidth * 0.2;
      const flick = Math.abs(velocity) > 0.35 && Math.sign(velocity) === Math.sign(dx);
      if (far || flick) slideTo(dx < 0 ? 1 : -1);
      else setStrip(0, true);
    }
  };
  viewport.addEventListener("pointerup", endPointer);
  viewport.addEventListener("pointercancel", endPointer);

  // Trackpad pinch (and ctrl + scroll) zooms around the pointer.
  viewport.addEventListener("wheel", (event) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    applyZoom(zoomAround(zoom.scale * Math.exp(-event.deltaY / 100), event.clientX, event.clientY));
  }, { passive: false });

  dialog.addEventListener("close", () => {
    if (dialog.open) return; // already reopened
    pointers.clear();
    gesture = null;
    sliding = false;
    zoomOut();
    setStrip(0);
    previewImage.removeAttribute("src");
    const returnTo = items[current];
    items = [];
    placeNeighbours();
    // Leave the carousel showing the image the visitor stopped on.
    if (returnTo?.isConnected) {
      returnTo.scrollIntoView({ block: "nearest", inline: "start" });
      returnTo.focus({ preventScroll: true });
    }
  });
})();
