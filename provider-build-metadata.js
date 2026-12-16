// This header is added after minification, so old clients simply ignore it.
function createProviderHeader(entry) {
  if (!entry || typeof entry.value !== 'string' || typeof entry.version !== 'string' ||
      !/^[A-Za-z0-9_.-]+$/.test(entry.value) || !/^[A-Za-z0-9_.+-]+$/.test(entry.version)) {
    throw new Error('Each built provider needs a valid manifest ID and version');
  }
  return `// @vega-provider ${entry.value}\n// @vega-version ${entry.version}\n`;
}

function extractManifestProviders(parsed) {
  const items = Array.isArray(parsed)
    ? parsed
    : parsed && Array.isArray(parsed.providers)
      ? parsed.providers
      : [];
  return items.filter(
    (entry) => entry && !(entry.type === 'source' && !entry.value),
  );
}

module.exports = {createProviderHeader, extractManifestProviders};
