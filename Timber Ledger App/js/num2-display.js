(() => {
  function apply() {
    if (location.hash !== "#/num2/billing") return;
    const mode = document.querySelector('input[name="saleMode"]:checked');
    const bundles = document.getElementById("bundles");
    const bundleRow = document.getElementById("bundleLabel")?.parentElement;
    if (!mode || !bundles || !bundleRow) return;
    const sawDust = mode.value === "sawdust";
    bundles.hidden = sawDust;
    bundleRow.hidden = sawDust;
    if (sawDust && bundles.value) {
      bundles.value = "";
      bundles.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }
  function setup() {
    const modes = document.querySelectorAll('input[name="saleMode"]');
    if (!modes.length || modes[0].dataset.modeDisplay) return;
    modes.forEach((mode) => { mode.dataset.modeDisplay = "true"; mode.addEventListener("change", () => setTimeout(apply, 0)); });
    document.getElementById("breadthSootLess")?.setAttribute("tabindex", "-1");
    document.getElementById("thicknessSootLess")?.setAttribute("tabindex", "-1");
    apply();
  }
  addEventListener("DOMContentLoaded", () => setTimeout(setup, 120));
  addEventListener("hashchange", () => setTimeout(setup, 120));
})();
