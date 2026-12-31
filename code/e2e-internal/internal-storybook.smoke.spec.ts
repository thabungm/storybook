import { expect, test } from '@playwright/test';
import process from 'process';

import { PREVIEW_STORY_TIMEOUT, waitForPreviewReady } from './helpers.ts';

/**
 * Smoke tests for the internal Storybook UI (`code/.storybook`), not sandbox templates.
 *
 * Run locally (from repo root) with internal Storybook on port 6006:
 *   cd code && pnpm storybook:ui
 *   pnpm task e2e-tests-internal --no-link -s e2e-tests-internal
 *   # or: cd code && pnpm exec playwright test -c e2e-internal/playwright.config.ts
 */

const storybookUrl = process.env.STORYBOOK_URL || 'http://localhost:6006';
const runsAgainstDevServer = !['build', 'static'].includes(process.env.STORYBOOK_TYPE || 'dev');

/** Stable core template story shipped with the internal UI. */
const STORY_PATH = '/story/core-basics--basic';

const NO_JS_HEADING = 'This Storybook needs JavaScript';
const LOAD_FAILED_HEADING = 'Storybook could not load';
const CONFIG_GUIDANCE = 'likely due to a configuration issue';
/** Matches the story file in development and its hashed chunk in a build. */
const STORY_FILE = /example-stories\/Button\.stories(\.tsx|-[\w-]+\.js)(\?|$)/;
const VITE_PREVIEW_ENTRY = /vite-app\.js/;
const BASIC_STORY_IFRAME = '/iframe.html?id=core-basics--basic&viewMode=story';
const BUTTON_DOCS_IFRAME = '/iframe.html?id=example-button--docs&viewMode=docs';

const previewUrl = (path: string, hostname?: string) => {
  const url = new URL(path, storybookUrl);
  if (hostname) {
    url.hostname = hostname;
  }
  return url.href;
};

test.describe('internal Storybook UI', () => {
  test.setTimeout(60_000);

  test('loads a story in the preview iframe', async ({ page }) => {
    await page.goto(`${storybookUrl}/?path=${STORY_PATH}`);
    await expect(page.locator('#storybook-preview-iframe')).toBeVisible();
    await waitForPreviewReady(page);

    const preview = page.frameLocator('#storybook-preview-iframe');
    await expect(preview.getByRole('button', { name: 'Click Me!' })).toBeVisible({
      timeout: PREVIEW_STORY_TIMEOUT,
    });
  });

  test('restricts which pages can embed the manager and the preview', async ({ request }) => {
    test.skip(!runsAgainstDevServer, 'Only the dev server sets frame-ancestors');

    const manager = await request.get(`${storybookUrl}/`);
    expect(manager.headers()['content-security-policy']).toContain("frame-ancestors 'self'");

    const preview = await request.get(`${storybookUrl}/iframe.html`);
    expect(preview.headers()['content-security-policy']).toContain("frame-ancestors 'self'");
  });

  test('shows no new message over a working story (explain-blank-storybook-page AC7)', async ({
    page,
  }) => {
    await page.goto(`${storybookUrl}/?path=${STORY_PATH}`);
    await waitForPreviewReady(page);

    const preview = page.frameLocator('#storybook-preview-iframe');
    await expect(preview.getByRole('button', { name: 'Click Me!' })).toBeVisible({
      timeout: PREVIEW_STORY_TIMEOUT,
    });
    await expect(preview.locator('body > .sb-noscript')).toHaveCount(1);
    await expect(preview.locator('body > .sb-noscript')).toBeHidden();
    await expect(preview.locator('body > .sb-errordisplay')).toHaveCount(1);
    await expect(preview.locator('body > .sb-errordisplay')).toBeHidden();
    await expect(page.locator('#sb-manager-load-error')).toHaveCount(1);
    await expect(page.locator('#sb-manager-load-error')).toBeHidden();
  });

  test('renders a docs page with no new message (explain-blank-storybook-page AC8)', async ({
    page,
  }) => {
    await page.goto(previewUrl(BUTTON_DOCS_IFRAME));

    await expect(
      page.locator('#storybook-docs').getByRole('heading', { name: 'Button' }).first()
    ).toBeVisible({ timeout: PREVIEW_STORY_TIMEOUT });
    await expect(page.locator('body > .sb-noscript')).toHaveCount(1);
    await expect(page.locator('body > .sb-noscript')).toBeHidden();
    await expect(page.locator('body > .sb-errordisplay')).toHaveCount(1);
    await expect(page.locator('body > .sb-errordisplay')).toBeHidden();
  });

  test('keeps the configuration guidance for an unknown story (explain-blank-storybook-page AC9)', async ({
    page,
  }) => {
    const suffix = (process.env.HULA_E2E_CASE_TOKEN || process.env.HULA_E2E_RUN_ID || 'local')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');

    await page.goto(previewUrl(`/iframe.html?id=does-not-exist-${suffix}--story&viewMode=story`));

    const errorDisplay = page.locator('body > .sb-errordisplay');
    await expect(errorDisplay).toBeVisible({ timeout: PREVIEW_STORY_TIMEOUT });
    await expect(errorDisplay.getByText(CONFIG_GUIDANCE)).toBeVisible();
    await expect(errorDisplay.locator('.sb-errordisplay_loadfailed').first()).toBeAttached();
    await expect(errorDisplay.locator('.sb-errordisplay_loadfailed:visible')).toHaveCount(0);
  });

  test('shows each error-screen variant in its review story (explain-blank-storybook-page AC15)', async ({
    page,
  }) => {
    await page.goto(previewUrl('/iframe.html?id=preview-errors--load-error&viewMode=story'));

    const loadErrorStory = page.locator('#storybook-root');
    await expect(loadErrorStory.locator('.sb-errordisplay_loadfailed').first()).toBeVisible({
      timeout: PREVIEW_STORY_TIMEOUT,
    });
    await expect(loadErrorStory.locator('.sb-errordisplay_config')).toHaveCount(2);
    await expect(loadErrorStory.locator('.sb-errordisplay_config:visible')).toHaveCount(0);

    await page.goto(previewUrl('/iframe.html?id=preview-errors--my-error&viewMode=story'));

    const myErrorStory = page.locator('#storybook-root');
    await expect(myErrorStory.getByText(CONFIG_GUIDANCE)).toBeVisible({
      timeout: PREVIEW_STORY_TIMEOUT,
    });
    await expect(myErrorStory.locator('.sb-errordisplay_loadfailed')).toHaveCount(3);
    await expect(myErrorStory.locator('.sb-errordisplay_loadfailed:visible')).toHaveCount(0);
  });
});

test.describe('internal Storybook UI with JavaScript off', () => {
  test.use({ javaScriptEnabled: false });

  test('explains that the manager needs JavaScript (explain-blank-storybook-page AC1)', async ({
    page,
  }) => {
    await page.goto(`${storybookUrl}/?path=${STORY_PATH}`);

    // Playwright's text matching skips <noscript> content, so the note's text is read directly.
    const note = page.locator('body > noscript > .sb-noscript');
    await expect(note.getByRole('heading', { level: 1, name: NO_JS_HEADING })).toBeVisible();
    await expect(note).toBeVisible();
    await expect(note).toContainText('Turn JavaScript on');
  });

  test('explains that a story needs JavaScript (explain-blank-storybook-page AC2)', async ({
    page,
  }) => {
    await page.goto(previewUrl(BASIC_STORY_IFRAME));

    await expect(page.locator('body > .sb-noscript')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: NO_JS_HEADING })).toBeVisible();
    await expect(page.locator('body > .sb-noscript > .sb-noscript_main')).toContainText(
      'Turn JavaScript on'
    );
  });

  test('explains that a docs page needs JavaScript (explain-blank-storybook-page AC3)', async ({
    page,
  }) => {
    await page.goto(previewUrl(BUTTON_DOCS_IFRAME));

    await expect(page.locator('body > .sb-noscript')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: NO_JS_HEADING })).toBeVisible();
    await expect(page.locator('body > .sb-noscript > .sb-noscript_main')).toContainText(
      'Turn JavaScript on'
    );
  });
});

test.describe('internal Storybook UI when a file fails to load', () => {
  test.setTimeout(60_000);

  test('shows a message when the manager runtime does not download (explain-blank-storybook-page AC4)', async ({
    page,
  }) => {
    await page.route(/\/sb-manager\/runtime\.js(\?|$)/, (route) => route.abort());

    await page.goto(`${storybookUrl}/?path=${STORY_PATH}`);

    const loadError = page.locator('#sb-manager-load-error');
    await expect(loadError).toBeVisible();
    await expect(loadError).toHaveAttribute('role', 'alert');
    await expect(loadError.getByRole('heading', { name: LOAD_FAILED_HEADING })).toBeVisible();
    await expect(loadError.getByText('Reload the page')).toBeVisible();
  });

  test('shows the error box when the preview entry does not download (explain-blank-storybook-page AC5)', async ({
    page,
  }) => {
    test.skip(!runsAgainstDevServer, 'The entry file name is hashed in builds');
    await page.route(VITE_PREVIEW_ENTRY, (route) => route.abort());

    await page.goto(previewUrl(BASIC_STORY_IFRAME, 'localhost'));

    const errorDisplay = page.locator('body > .sb-errordisplay');
    await expect(errorDisplay).toBeVisible({ timeout: PREVIEW_STORY_TIMEOUT });
    await expect(errorDisplay.locator('.sb-errordisplay_loadfailed').first()).toBeVisible();
    await expect(errorDisplay.getByText(CONFIG_GUIDANCE)).toHaveCount(1);
    await expect(errorDisplay.getByText(CONFIG_GUIDANCE)).toBeHidden();
  });

  for (const { ac, kind, path } of [
    { ac: 'AC6', kind: 'story', path: '/iframe.html?id=example-button--primary&viewMode=story' },
    { ac: 'AC16', kind: 'docs page', path: BUTTON_DOCS_IFRAME },
  ]) {
    test(`says a ${kind} file failed to load instead of blaming configuration (explain-blank-storybook-page ${ac})`, async ({
      page,
    }) => {
      await page.route(STORY_FILE, (route) => route.abort());

      await page.goto(previewUrl(path));

      const errorDisplay = page.locator('body > .sb-errordisplay');
      await expect(errorDisplay).toBeVisible({ timeout: PREVIEW_STORY_TIMEOUT });
      await expect(page.locator('#error-message')).toContainText('Button.stories');
      await expect(errorDisplay.locator('.sb-errordisplay_loadfailed').first()).toBeVisible();
      await expect(errorDisplay.locator('.sb-errordisplay_config')).toHaveCount(2);
      await expect(errorDisplay.locator('.sb-errordisplay_config:visible')).toHaveCount(0);
    });
  }

  test('keeps the hostname message when the preview entry does not download on another host (explain-blank-storybook-page AC14)', async ({
    page,
  }) => {
    test.skip(!runsAgainstDevServer, 'The hostname message exists only in development');
    await page.route(VITE_PREVIEW_ENTRY, (route) => route.abort());

    await page.goto(previewUrl(BASIC_STORY_IFRAME, '127.0.0.1'));

    await expect(page.locator('#storybook-root')).toContainText('another hostname than localhost');
    await expect(page.locator('body > .sb-errordisplay')).toHaveCount(1);
    await expect(page.locator('body > .sb-errordisplay')).toBeHidden();
  });
});
