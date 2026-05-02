import assert from "node:assert/strict";
import { clampRect } from "../../src/ocr/image-crop.js";

assert.deepEqual(
  clampRect(
    {
      left: -10,
      top: 5,
      width: 50,
      height: 20
    },
    {
      width: 100,
      height: 100
    }
  ),
  {
    left: 0,
    top: 5,
    width: 40,
    height: 20
  }
);

assert.deepEqual(
  clampRect(
    {
      left: 90,
      top: 90,
      width: 50,
      height: 50
    },
    {
      width: 100,
      height: 100
    }
  ),
  {
    left: 90,
    top: 90,
    width: 10,
    height: 10
  }
);

console.log("image crop ok");
