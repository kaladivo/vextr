/**
 * WebKit wakes a quiet worker that holds WebAssembly memory a second late, and a reload in that second loses the change
 * that was on its way to the database. An empty timer keeps the worker awake. One second was enough, two were not.
 */
setInterval(() => {}, 500);
