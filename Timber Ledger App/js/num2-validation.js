(() => {
  const positive = (value) => Number.isFinite(Number(value)) && Number(value) > 0;
  function setLimits() {
    if (location.hash !== "#/num2/billing") return;
    ["length", "breadth", "thickness", "rate", "pieces", "dustWeight", "dustRate"].forEach((id) => document.getElementById(id)?.setAttribute("min", "0.001"));
    document.getElementById("bundles")?.setAttribute("min", "0");
  }
  document.addEventListener("submit", (event) => {
    if (event.target.id === "lengthForm") {
      const read = (id) => document.getElementById(id).value;
      const values = ["length", "breadth", "thickness", "rate", "pieces"].map(read);
      if (!values.every(positive)) {
        event.preventDefault(); event.stopImmediatePropagation();
        alert("Length, breadth, thickness, rate, and pieces must all be greater than zero."); return;
      }
      let breadth = Number(read("breadth")) * (document.getElementById("breadthUnit").value === "soot" ? .125 : 1);
      let thickness = Number(read("thickness")) * (document.getElementById("thicknessUnit").value === "soot" ? .125 : 1);
      if (document.getElementById("breadthSootLess").checked) breadth -= .125;
      if (document.getElementById("thicknessSootLess").checked) thickness -= .125;
      if (breadth <= 0 || thickness <= 0) {
        event.preventDefault(); event.stopImmediatePropagation();
        alert("A soot-less deduction cannot make breadth or thickness zero or negative.");
      }
    }
    if (event.target.id === "dustForm") {
      const weight = document.getElementById("dustWeight").value;
      const rate = document.getElementById("dustRate").value;
      if (!positive(weight) || !positive(rate)) {
        event.preventDefault(); event.stopImmediatePropagation();
        alert("Weight and rate must both be greater than zero.");
      }
    }
  }, true);
  document.addEventListener("input", (event) => {
    if (event.target.id === "bundles" && Number(event.target.value) < 0) event.target.value = "0";
  });
  addEventListener("DOMContentLoaded", () => setTimeout(setLimits, 100));
  addEventListener("hashchange", () => setTimeout(setLimits, 100));
})();
