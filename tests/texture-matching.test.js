import assert from 'node:assert/strict';
import test from 'node:test';
import { existingColorMapIssue, selectTextureEntry } from '../src/model/texture-matching.js';

const textureNames = [
  'T_R2T1AogusitaMd10011Bangs_D.png',
  'T_R2T1AogusitaMd10011Hair_D.png',
  'T_R2T1AogusitaMd10011Face_D.png',
  'T_R2T1AogusitaMd10011Up_D.png',
  'T_R2T1AogusitaMd10011Down_D.png',
  'T_R2T1AogusitaMd10011Cloth_D.png',
  'T_R2T1AogusitaMd10011Alpha_D.png',
  'T_R2T1AogusitaMd10011Eye_D.png',
  'T_R2T1AogusitaMd10011Bangs_HM.png',
  'T_R2T1AogusitaMd10011Bangs_Switch_D.png',
  'T_R2T1AogusitaMd10011Hair_N.png',
  'T_R2T1AogusitaMd10011Face_ID.png',
  'T_R2T1AogusitaMd10011Eye_HET.png',
  'T_DefaultColorWhite_D.png',
  'T_DefaultMaskGreen_M.png',
  'T4_Tile_D.png',
  'T_R2T1AogusitaMd10011_Skin.png'
].map(name => ({ name }));

test('selects each Augusta material diffuse rather than auxiliary or generic maps', () => {
  for (const part of ['Bangs', 'Hair', 'Face', 'Up', 'Down', 'Cloth', 'Alpha', 'Eye']) {
    const material = `MI_R2T1AogusitaMd10011${part}`;
    assert.equal(
      selectTextureEntry(material, material.replace(/^MI_/, ''), textureNames)?.name,
      `T_R2T1AogusitaMd10011${part}_D.png`
    );
  }
});

test('prefers _D diffuse when equivalent color variants are available', () => {
  const entries = [
    { name: 'T_R2T1AogusitaMd10011Hair_BC.png' },
    { name: 'T_R2T1AogusitaMd10011Hair_D.png' }
  ];
  assert.equal(selectTextureEntry('R2T1AogusitaHair', '', entries)?.name, entries[1].name);
});

test('does not use the non-diffuse _Skin texture as a color map', () => {
  const entries = [{ name: 'T_R2T1AogusitaMd10011_Skin.png' }];
  assert.equal(selectTextureEntry('MI_R2T1AogusitaMd10011Skin', '', entries), null);
});

test('flags unloaded and non-diffuse existing maps for replacement', () => {
  assert.equal(existingColorMapIssue({ map: { name: 'valid_D.png', image: { width: 4, height: 4 } } }), null);
  assert.match(existingColorMapIssue({ map: { name: 'unloaded.png' } }), /no loaded image/);
  assert.match(existingColorMapIssue({ map: { name: 'T_DefaultColorWhite_D.png', image: { width: 4, height: 4 } } }), /not a color diffuse/);
  assert.match(existingColorMapIssue({ map: { name: 'T_R2T1AogusitaHair_Switch_D.png', image: { width: 4, height: 4 } } }), /not a color diffuse/);
  assert.match(existingColorMapIssue({ map: { name: 'T_R2T1Aogusita_Skin.png', image: { width: 4, height: 4 } } }), /not a color diffuse/);
});
