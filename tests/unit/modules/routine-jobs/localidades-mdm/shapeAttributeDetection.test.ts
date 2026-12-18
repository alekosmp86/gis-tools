import { describe, expect, it } from "vitest";
import { detectShapeAttributes } from "@/modules/routine-jobs/ui/localidades-mdm/shapes/shapeAttributeDetection";

describe("detectShapeAttributes (LG-19)", () => {
  it("should preselect the code, name and prefix attributes by their MDM names, and never take cloc_iso as the prefix", () => {
    expect(detectShapeAttributes(["cloc_iso", "NOMBRE", "codloc_cor"])).toEqual({
      codeAttr: "cloc_iso",
      nameAttr: "NOMBRE",
      prefixAttr: "codloc_cor",
    });
    expect(detectShapeAttributes(["cloc_iso"]).prefixAttr).toBeNull();
  });
});
