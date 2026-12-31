import { describe, expect, it } from 'vitest';

import { NoStoryMatchError } from '../../../preview-errors.ts';
import { isModuleLoadError } from './isModuleLoadError.ts';

describe('isModuleLoadError', () => {
  it.each([
    [
      'a Chrome module fetch failure',
      new TypeError(
        'Failed to fetch dynamically imported module: http://localhost:6006/src/Button.stories.tsx'
      ),
    ],
    [
      'a Firefox module fetch failure',
      new TypeError(
        'error loading dynamically imported module: http://localhost:6006/src/Button.stories.tsx'
      ),
    ],
    ['a Safari module fetch failure', new TypeError('Importing a module script failed.')],
    [
      'a webpack ChunkLoadError',
      {
        name: 'ChunkLoadError',
        message: 'Loading chunk 412 failed.\n(error: http://localhost:6006/412.iframe.bundle.js)',
      },
    ],
    [
      'a webpack CSS chunk failure',
      new Error('Loading CSS chunk 412 failed.\n(http://localhost:6006/412.css)'),
    ],
    [
      'a Vite CSS preload failure',
      new Error('Unable to preload CSS for /assets/Button-abc123.css'),
    ],
  ])('recognises %s as a failed download (explain-blank-storybook-page AC11)', (_, error) => {
    expect(isModuleLoadError(error)).toBe(true);
  });

  it.each([
    ['a ReferenceError', new ReferenceError('FAIL is not defined')],
    ['a NoStoryMatchError', new NoStoryMatchError({ storySpecifier: 'missing--story' })],
    [
      'a renderError',
      {
        message: 'Expecting a valid React element from the story',
        stack: 'Did you forget to return the component from the story function?',
      },
    ],
  ])('treats %s as an ordinary error (explain-blank-storybook-page AC11)', (_, error) => {
    expect(isModuleLoadError(error)).toBe(false);
  });
});
