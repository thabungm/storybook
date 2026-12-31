// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableJavaScriptEvaluation":true}}
// Keeps the parsed manager page inert: happy-dom would otherwise run its module script and fetch its imports.
import { readFile } from 'node:fs/promises';

import type { Options } from 'storybook/internal/types';

import { join } from 'pathe';
import { expect, it } from 'vitest';

import { customHeadHasFavicon, renderHTML } from './template.ts';

const template = `
<head>
<% if (favicon.endsWith('.svg')) {%>
<link rel="icon" type="image/svg+xml" href="./<%= favicon %>" />
<% } else if (favicon.endsWith('.ico')) { %>
<link rel="icon" type="image/x-icon" href="./<%= favicon %>" />
<% } %>
<% if (typeof head !== 'undefined') { %><%- head %><% } %>
</head>
`;

const renderManagerHtml = (customHead = '') =>
  renderHTML(
    Promise.resolve(template),
    Promise.resolve('Example'),
    Promise.resolve('favicon.svg'),
    Promise.resolve(customHead),
    [],
    [],
    Promise.resolve({}),
    Promise.resolve({}),
    Promise.resolve('info'),
    Promise.resolve({}),
    Promise.resolve({}),
    {
      versionCheck: undefined,
      configType: 'DEVELOPMENT',
    } as Options,
    {}
  );

const renderRealManagerHtml = (configType: Options['configType']) =>
  renderHTML(
    readFile(join(import.meta.dirname, '../../../assets/server/template.ejs'), 'utf8'),
    Promise.resolve('Example'),
    Promise.resolve('favicon.svg'),
    Promise.resolve(''),
    [],
    ['./sb-addons/example/manager-bundle.js'],
    Promise.resolve({}),
    Promise.resolve({}),
    Promise.resolve('info'),
    Promise.resolve({}),
    Promise.resolve({}),
    {
      versionCheck: undefined,
      configType,
    } as Options,
    {}
  );

it('renders the default manager favicon when custom head does not provide one', async () => {
  const html = await renderManagerHtml('<link rel="stylesheet" href="./manager.css" />');

  expect(html).toContain('href="./favicon.svg"');
  expect(html).toContain('href="./manager.css"');
});

it('does not render the default manager favicon when custom head provides an icon', async () => {
  const html = await renderManagerHtml('<link rel="icon" type="image/png" href="./ui.png" />');

  expect(html).not.toContain('href="./favicon.svg"');
  expect(html).toContain('href="./ui.png"');
});

it('detects shortcut icon links without treating touch icons as favicons', () => {
  expect(customHeadHasFavicon('<link rel="shortcut icon" href="./favicon.ico" />')).toBe(true);
  expect(customHeadHasFavicon('<link rel="apple-touch-icon" href="./touch.png" />')).toBe(false);
});

it.each(['PRODUCTION', 'DEVELOPMENT'] as const)(
  'renders the no-JavaScript note and a hidden load-failure message for %s (explain-blank-storybook-page AC12)',
  async (configType) => {
    const html = await renderRealManagerHtml(configType);

    const doc = new DOMParser().parseFromString(html, 'text/html');
    const loadError = doc.querySelector('body > #sb-manager-load-error');
    const moduleScript = doc.querySelector('body > script[type="module"]')!;
    const handlerScript = [...doc.querySelectorAll('body > script:not([type])')].find((script) =>
      script.textContent?.includes('function __onStorybookManagerLoadingError')
    );

    expect(doc.querySelector('body > noscript')?.textContent).toContain(
      'This Storybook needs JavaScript'
    );
    expect(loadError).toHaveProperty('hidden', true);
    expect(loadError?.getAttribute('role')).toBe('alert');
    expect(loadError?.textContent).toContain('Storybook could not load');
    expect(doc.getElementById('root')?.childElementCount).toBe(0);
    expect(moduleScript.getAttribute('onerror')).toBe('__onStorybookManagerLoadingError()');
    expect(moduleScript.textContent).toContain("import './sb-addons/example/manager-bundle.js';");
    expect(handlerScript).toBeDefined();
    expect(
      handlerScript!.compareDocumentPosition(moduleScript) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  }
);
