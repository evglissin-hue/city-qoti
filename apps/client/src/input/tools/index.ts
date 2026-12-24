// Tool registry: one line per tool, in alphabetical order by id. The toolbar orders tools by
// their `order` field and shows each lens its own and shared tools.
import type { ToolContext } from '../context';
import type { Tool } from '../tool';
import { buildingTool } from './building';
import { customizeTool } from './customize';
import { decorTool } from './decor';
import { districtTool } from './district';
import { eraseTool } from './erase';
import { eveningTool } from './evening';
import { fenceTool } from './fence';
import { fieldTool } from './field';
import { flowersTool } from './flowers';
import { gatherTool } from './gather';
import { inspectTool } from './inspect';
import { layoutTool } from './layout';
import { moveTool } from './move';
import { noteTool } from './note';
import { planTool } from './plan';
import { projectTool } from './project';
import { roadTool } from './road';
import { festivalSiteTool, guardTool, pondTool, wallTool } from './seasons';
import { terrainTool } from './terrain';
import { treeTool } from './tree';
import { wayTool } from './way';
import { zoneTool } from './zone';

export type ToolFactory = (ctx: ToolContext) => Tool;

// prettier-ignore
export const toolFactories: readonly ToolFactory[] = [
  buildingTool,
  customizeTool,
  decorTool,
  districtTool,
  eraseTool,
  eveningTool,
  fenceTool,
  festivalSiteTool,
  fieldTool,
  flowersTool,
  gatherTool,
  guardTool,
  inspectTool,
  roadTool('lane'),
  layoutTool,
  moveTool,
  noteTool,
  roadTool('path'),
  planTool,
  pondTool,
  projectTool,
  roadTool('street'),
  terrainTool,
  treeTool,
  wallTool,
  wayTool,
  zoneTool,
];
