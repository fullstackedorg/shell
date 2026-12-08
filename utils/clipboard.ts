export function copyText(text: string) {
    // the app's own clipboard where it has one (iOS), which navigator.clipboard
    // can't reach from a page there
    const copy = globalThis.fullstacked?.clipboard?.copy;
    if (copy) {
        copy(text);
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(() => {
            fallbackCopyText(text);
        });
    } else {
        fallbackCopyText(text);
    }
}

function fallbackCopyText(text: string) {
    const textArea = document.createElement("textarea");
    textArea.value = text;
    // Avoid scrolling to bottom
    textArea.style.top = "0";
    textArea.style.left = "0";
    textArea.style.position = "fixed";
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
        document.execCommand("copy");
    } catch (err) {
        // Fallback failed
    }
    document.body.removeChild(textArea);
}
