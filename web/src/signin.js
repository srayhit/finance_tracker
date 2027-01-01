/* Google returns here. Pass its answer to the LedgerLab window that asked, which checks it and deletes it. */
if (localStorage.getItem('ll-state') && location.hash.length > 1) localStorage.setItem('ll-signin', location.hash);
history.replaceState(null, '', location.pathname);
window.close();
