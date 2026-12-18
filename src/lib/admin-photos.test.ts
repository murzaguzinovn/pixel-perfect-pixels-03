import { describe, expect, it } from "vitest";
import { requestPhotos } from "./admin-photos";

const id = "ab123456-1234-4123-8123-123456789abc";
const prefix = id + "/";

describe("admin request photos", () => {
  it("keeps supported numbered images in the request folder", () => {
    const paths = ["1.jpg", "2.jpeg", "3.png", "4.webp", "5.png"].map((f) => prefix + f);
    expect(requestPhotos(id, paths)).toEqual(paths);
  });

  it("ignores unrelated folders, nested names and invalid slots", () => {
    expect(requestPhotos(id, [
      "cb123456-1234-4123-8123-123456789abc/1.jpg",
      null,
      ...["../1.png", "0.png", "6.png", "1.svg", "1.png/a", "1.jpg?x", "2.png\n"].map((f) => prefix + f),
    ])).toEqual([]);
    expect(requestPhotos("..", ["../1.jpg"])).toEqual([]);
  });

  it("limits each slot to one object", () => {
    const path = prefix + "1.jpg";
    expect(requestPhotos(id, [path, path, prefix + "1.png"])).toEqual([path]);
  });
});
