// Dịch cả camera và tâm nhìn cùng một đoạn: giữ nguyên góc ngước nhưng không xuống dưới đất.
export function undoGroundLift(camera, controls, state) {
  if (!state.lift) return;
  camera.position.y -= state.lift; controls.target.y -= state.lift; state.lift = 0;
}
export function applyGroundLift(camera, controls, state, floor = .24) {
  state.lift = Math.max(0, floor - camera.position.y);
  if (state.lift) { camera.position.y += state.lift; controls.target.y += state.lift; }
  camera.lookAt(controls.target);
}
