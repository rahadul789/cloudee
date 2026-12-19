export function initDishShowcase(root) {
  const stage = root.querySelector(".dish-stage");
  const photo = root.querySelector(".dish-photo");
  const name = root.querySelector("#dish-name");
  const dots = [...root.querySelectorAll("[data-dish]")];
  const playback = root.querySelector(".dish-play");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let current = 0, timer, start;
  let paused = motion.matches;
  let visible = true;

  function schedule() {
    clearTimeout(timer);
    if (!paused && visible && !document.hidden) {
      timer = setTimeout(() => select(current + 1), 5500);
    }
  }

  function select(index) {
    current = (index + dots.length) % dots.length;
    dots.forEach((dot, i) => dot.setAttribute("aria-current", String(i === current)));
    const dot = dots[current];
    name.textContent = dot.getAttribute("aria-label");
    photo.src = dot.dataset.dish;
    if (!motion.matches) photo.animate([
      { opacity: 0, transform: "scale(.86) rotate(-10deg)" },
      { opacity: 1, transform: "scale(1) rotate(0)" }
    ], { duration: 420, easing: "ease-out" });
    schedule();
  }

  function setPaused(value) {
    paused = value;
    root.classList.toggle("is-paused", paused);
    playback.setAttribute("aria-label", paused ? "স্লাইডশো চালু করুন" : "স্লাইডশো থামান");
    playback.querySelector("path").setAttribute("d", paused ? "M8 5v14l10-7Z" : "M9 6v12m6-12v12");
    name.setAttribute("aria-live", paused ? "polite" : "off");
    schedule();
  }

  dots.forEach((dot, i) => dot.addEventListener("click", () => select(i)));
  root.querySelector(".dish-prev").addEventListener("click", () => select(current - 1));
  root.querySelector(".dish-next").addEventListener("click", () => select(current + 1));
  playback.addEventListener("click", () => setPaused(!paused));
  stage.addEventListener("pointerdown", event => {
    start = event.clientX;
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener("pointerup", event => {
    const dx = event.clientX - start;
    if (Math.abs(dx) > 40) select(current + Math.sign(-dx));
  });
  function showFallback() {
    if (!photo.src.endsWith("/images/foodbela-feast.svg")) photo.src = "/images/foodbela-feast.svg";
  }
  photo.addEventListener("error", showFallback);
  if (photo.complete && !photo.naturalWidth) showFallback();
  motion.addEventListener("change", () => setPaused(motion.matches));
  document.addEventListener("visibilitychange", schedule);
  root.addEventListener("focusin", event => {
    if (event.target.matches(":focus-visible")) setPaused(true);
  });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    }).observe(root);
  }
  root.querySelector(".dish-controls").hidden = false;
  setPaused(paused);
}
