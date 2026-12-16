// Expressive Code options, here rather than in astro.config.ts so that
// Starlight's <Code> component (used by Example.astro) can load them: options
// with functions can't be passed to it from the Astro config.
/** @type {import('@astrojs/starlight/expressive-code').StarlightExpressiveCodeOptions} */
export default {
  themes: ["github-light-default", "github-dark-default", "github-light-high-contrast"],
  useStarlightDarkModeSwitch: false,
  // Wrap long lines instead of scrolling: Expressive Code gives a
  // scrolling block an unnamed role="region", and two on a page fail axe.
  defaultProps: { wrap: true },
  // Flat, like the code under each demo.
  styleOverrides: { frames: { frameBoxShadowCssValue: "none" } },
  themeCssRoot: "html",
  themeCssSelector: (theme) => {
    const map = {
      "github-light-default": '[data-theme="light"]',
      "github-dark-default": '[data-theme="dark"]',
      "github-light-high-contrast": '[data-theme="high-contrast"]',
    };
    return map[theme.name] ?? `[data-theme="${theme.type}"]`;
  },
};
