import { runImportTask } from './importTask';

// The worker takes one file at a time: the main thread sends the bytes, this side counts the
// archive, reads the workbook and hands the sheets — or the refusal — back with the id that
// came with the file.
self.onmessage = async (event: MessageEvent) => {
  self.postMessage(await runImportTask(event.data));
};
