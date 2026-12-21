// Shapes a CustomRole row (with permissions + category limits included) for grantProblem().
export function roleShape(role) {
  return {
    name: role.name,
    permissionKeys: role.permissions.map((p) => p.permission?.key ?? p.key),
    inventoryCategoryIds: (role.inventoryCategories || []).map((c) => c.categoryId),
    assetCategoryIds: (role.assetCategories || []).map((c) => c.categoryId),
  };
}

/** Include for loading a role the way roleShape expects it. */
export const roleInclude = {
  permissions: { where: { permission: { isActive: true } }, include: { permission: true } },
  inventoryCategories: true,
  assetCategories: true,
};
