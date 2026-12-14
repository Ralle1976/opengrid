import { configure } from '@testing-library/react';

// The suite runs many files in parallel, and a query that waits for the app to
// render needs more room than the default second.
configure({ asyncUtilTimeout: 5000 });

function readBlob<T>(blob: Blob, how: (reader: FileReader, blob: Blob) => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as T);
    reader.onerror = () => reject(reader.error);
    how(reader, blob);
  });
}

// jsdom has neither Blob.arrayBuffer() nor Blob.text(); FileReader reads the same bytes.
if (!Blob.prototype.arrayBuffer) {
  Blob.prototype.arrayBuffer = function (this: Blob) {
    return readBlob<ArrayBuffer>(this, (reader, blob) => reader.readAsArrayBuffer(blob));
  };
}
if (!Blob.prototype.text) {
  Blob.prototype.text = function (this: Blob) {
    return readBlob<string>(this, (reader, blob) => reader.readAsText(blob));
  };
}
