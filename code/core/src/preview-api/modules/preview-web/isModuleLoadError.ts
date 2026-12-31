const MODULE_LOAD_ERROR_MESSAGES = [
  // Chromium
  'failed to fetch dynamically imported module',
  // Firefox
  'error loading dynamically imported module',
  // Safari
  'importing a module script failed',
  // Vite
  'unable to preload css',
];

// webpack puts the chunk id in the middle of the message.
const WEBPACK_CHUNK_LOAD_ERROR = /loading (css )?chunk \S+ failed/;

/** Whether an error means the browser could not download a script or style file. */
export const isModuleLoadError = ({
  name = '',
  message = '',
}: {
  name?: string;
  message?: string;
}) => {
  const normalizedMessage = message.toLowerCase();

  return (
    name === 'ChunkLoadError' ||
    WEBPACK_CHUNK_LOAD_ERROR.test(normalizedMessage) ||
    MODULE_LOAD_ERROR_MESSAGES.some((text) => normalizedMessage.includes(text))
  );
};
