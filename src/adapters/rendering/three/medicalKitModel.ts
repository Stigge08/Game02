import { createSupplyPackModel } from "./supplyPackModel.js";

export function createMedicalKitModel(capacity: number) {
  return createSupplyPackModel(capacity, "medical");
}
