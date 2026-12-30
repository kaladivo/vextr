import { prepareZXingModule } from "barcode-detector";
import wasm from "zxing-wasm/reader/zxing_reader.wasm";

/** Browsers that cannot read QR codes load a reader. By default it comes from a public server, which would see who scans. */
prepareZXingModule({ overrides: { locateFile: () => new URL(wasm, location.href).href } });
