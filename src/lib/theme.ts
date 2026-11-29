// Light is the default. A saved choice of 'dark' adds the `dark` class to <html>.
export const THEME_STORAGE_KEY = 'gm-theme'

// Runs in <head> before the page paints, so there is no flash of the wrong theme.
export const THEME_SCRIPT = `(function(){try{if(localStorage.getItem('${THEME_STORAGE_KEY}')==='dark')document.documentElement.classList.add('dark')}catch(e){}})()`
