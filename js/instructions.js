document.addEventListener('DOMContentLoaded', function () {
    const overlay = document.getElementById('intro-overlay');
    const closeBtn = document.getElementById('intro-close');
    const startBtn = document.getElementById('intro-start');
    const instructionsBtn = document.getElementById('instructions-button');

    if (!overlay) return;

    overlay.classList.add('visible');

    const hide = () => overlay.classList.remove('visible');
    const show = () => overlay.classList.add('visible');

    closeBtn && closeBtn.addEventListener('click', hide);
    startBtn && startBtn.addEventListener('click', hide);
    instructionsBtn && instructionsBtn.addEventListener('click', show);
});
