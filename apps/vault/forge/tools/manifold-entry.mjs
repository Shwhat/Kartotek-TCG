import Module from 'manifold-3d';
import wasmBinary from 'manifold-3d/manifold.wasm';

let instance;
window.drawerManifold = () => {
  if (!instance) instance = Module({ wasmBinary }).then(module => {
    module.setup();
    return module;
  });
  return instance;
};
