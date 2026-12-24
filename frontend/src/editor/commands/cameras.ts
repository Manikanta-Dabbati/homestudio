import { newId } from '../../scene/ids';
import type { Scene } from '../../scene/types';
import { CommandError } from './errors';

export interface AddSavedCameraArgs {
  name: string;
  position: [number, number, number];
  target: [number, number, number];
  fov?: number;
}

export function addSavedCameraCommand(draft: Scene, args: AddSavedCameraArgs): string {
  const trimmed = args.name.trim();
  if (!trimmed) throw new CommandError('Viewpoint name cannot be empty.');
  const id = newId();
  draft.cameras.push({
    id,
    name: trimmed,
    position: [...args.position],
    target: [...args.target],
    fov: Math.max(20, Math.min(120, args.fov ?? 45)),
  });
  return id;
}

export function renameSavedCameraCommand(draft: Scene, args: { cameraId: string; name: string }): void {
  const cam = draft.cameras.find((c) => c.id === args.cameraId);
  if (!cam) throw new CommandError('Saved viewpoint not found.');
  const trimmed = args.name.trim();
  if (!trimmed) throw new CommandError('Viewpoint name cannot be empty.');
  cam.name = trimmed;
}

export function deleteSavedCameraCommand(draft: Scene, cameraId: string): void {
  draft.cameras = draft.cameras.filter((c) => c.id !== cameraId);
}
