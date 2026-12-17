'use strict';

let blobSdk = null;
let mockAdapter = null;

function getBlobSdk() {
  if (!blobSdk) {
    blobSdk = require('@vercel/blob');
  }
  return blobSdk;
}

function isCloudEnabled() {
  if (mockAdapter) return true;
  const token = (process.env.BLOB_READ_WRITE_TOKEN || '').trim();
  const storeId = (process.env.BLOB_STORE_ID || '').trim();
  return Boolean(token || storeId);
}

async function readPrivateJson(pathname) {
  if (!isCloudEnabled()) return null;

  if (mockAdapter) {
    return mockAdapter.read(pathname);
  }

  const { get, BlobNotFoundError } = getBlobSdk();
  try {
    const result = await get(pathname, {
      access: 'private',
      useCache: false
    });
    if (!result || result.statusCode !== 200 || !result.stream) {
      return null;
    }
    const text = await new Response(result.stream).text();
    if (!text) return null;
    return JSON.parse(text);
  } catch (err) {
    if (err instanceof BlobNotFoundError || (err && err.name === 'BlobNotFoundError')) {
      return null;
    }
    throw err;
  }
}

async function writePrivateJson(pathname, data) {
  if (!isCloudEnabled()) return false;

  if (mockAdapter) {
    await mockAdapter.write(pathname, data);
    return true;
  }

  const { put } = getBlobSdk();
  await put(pathname, JSON.stringify(data, null, 2), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json'
  });
  return true;
}

function _setMockCloudAdapter(adapter) {
  mockAdapter = adapter || null;
}

module.exports = {
  isCloudEnabled,
  readPrivateJson,
  writePrivateJson,
  _setMockCloudAdapter
};
