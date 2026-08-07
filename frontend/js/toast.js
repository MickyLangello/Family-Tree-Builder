/**
 * Ненавязчивые всплывающие уведомления (в отличие от alert()/confirm(),
 * не блокируют пользователя).
 */
let stack = null;

function ensureStack() {
  if (!stack) {
    stack = document.createElement("div");
    stack.className = "toast-stack";
    stack.setAttribute("role", "status");
    stack.setAttribute("aria-live", "polite");
    document.body.appendChild(stack);
  }
  return stack;
}

export function showToast(message, { duration = 4500 } = {}) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;

  const dismiss = () => {
    toast.classList.remove("is-visible");
    toast.addEventListener("transitionend", () => toast.remove(), { once: true });
  };
  toast.addEventListener("click", dismiss);

  ensureStack().appendChild(toast);
  requestAnimationFrame(() => toast.classList.add("is-visible"));
  setTimeout(dismiss, duration);
}
