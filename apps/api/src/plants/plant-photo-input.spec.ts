import { createPlantSchema, updatePlantSchema } from '@rootine/shared';

const UPLOAD_ID = '0f8e1c1e-5a39-4a43-9b4b-0a1b2c3d4e5f';

describe('photo input on plants', () => {
  it('create accepts the id of an upload', () => {
    const parsed = createPlantSchema.parse({ speciesLabel: 'Monstera', photoUpload: UPLOAD_ID });
    expect(parsed.photoUpload).toBe(UPLOAD_ID);
  });

  it('create does not accept anything but an upload id: no URL, no key', () => {
    expect(createPlantSchema.safeParse({ speciesLabel: 'Monstera', photoUpload: 'https://evil.example/x.jpg' }).success).toBe(false);
    expect(createPlantSchema.safeParse({ speciesLabel: 'Monstera', photoUpload: 'photos/u1/a.jpg' }).success).toBe(false);
  });

  it('a photo is optional', () => {
    expect(createPlantSchema.parse({ speciesLabel: 'Monstera' })).not.toHaveProperty('photoUpload');
  });

  it('PATCH does not take a photo: attaching goes through its own endpoint', () => {
    expect(updatePlantSchema.safeParse({ photoUpload: UPLOAD_ID }).success).toBe(false); // nothing left to change
    expect(updatePlantSchema.parse({ nickname: 'Monty', photoUpload: UPLOAD_ID })).toEqual({ nickname: 'Monty' });
  });
});
