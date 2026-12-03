(() => {
  const gallery = document.querySelector(".grandstrategy-gallery");
  const track = gallery?.querySelector(".grandstrategy-gallery-track");
  const slides = track ? [...track.querySelectorAll(".grandstrategy-slide")] : [];
  const controls = gallery?.querySelector(".grandstrategy-gallery-controls");
  const previous = controls?.querySelector(".grandstrategy-gallery-prev");
  const next = controls?.querySelector(".grandstrategy-gallery-next");
  const count = controls?.querySelector(".grandstrategy-gallery-count");
  if (!track || !controls || !previous || !next || !count || !slides.length) return;

  controls.hidden = false;
  let current = 0;
  let frame = 0;
  const update = () => {
    const trackLeft = track.getBoundingClientRect().left;
    current = slides.reduce((best, slide, index) => {
      const distance = Math.abs(slide.getBoundingClientRect().left - trackLeft);
      return distance < best.distance ? { index, distance } : best;
    }, { index: 0, distance: Infinity }).index;
    count.textContent = (current + 1) + " of " + slides.length;
    previous.disabled = current === 0;
    next.disabled = current === slides.length - 1;
  };
  const move = (direction) => {
    const target = Math.max(0, Math.min(slides.length - 1, current + direction));
    if (target === current) return;
    track.scrollTo({
      left: slides[target].offsetLeft - slides[0].offsetLeft,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
    });
    current = target;
    count.textContent = (current + 1) + " of " + slides.length;
    previous.disabled = current === 0;
    next.disabled = current === slides.length - 1;
  };
  previous.addEventListener("click", () => move(-1));
  next.addEventListener("click", () => move(1));
  track.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      move(event.key === "ArrowRight" ? 1 : -1);
    }
  });
  track.addEventListener("scroll", () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(update);
  }, { passive: true });
  window.addEventListener("resize", update);
  update();
})();
