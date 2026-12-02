// Jest-only stand-in for maplibre-gl. v6 publishes only an ESM "import" export,
// which Jest 27 can't resolve, and the real library can't initialise under jsdom.
// Tests that depend on specific behaviour override this with jest.mock().
export const addProtocol = () => {};
export const removeProtocol = () => {};
