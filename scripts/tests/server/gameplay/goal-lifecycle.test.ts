import { beforeAll, expect, test } from "bun:test";
import { GoalContext } from "@server/goals/GoalContext.ts";
import { GoalSelector } from "@server/goals/GoalSelector.ts";
import { Goal } from "@server/goals/Goal.ts";
import { Drifter } from "@server/entities/enemies/Drifter.ts";
import { Megaknight } from "@server/entities/enemies/Megaknight.ts";
import { JumpAttackGoal } from "@server/goals/builtin/JumpAttackGoal.ts";
import { WitherAirstrikeGoal } from "@server/goals/builtin/WitherAirstrikeGoal.ts";
import { WitherRotatingBeamGoal } from "@server/goals/builtin/WitherRotatingBeamGoal.ts";
import {
  bootstrapTestRegistries,
  makeRuntime,
  spawnPlayerLikeDynamic,
} from "@tests/helpers/worldFixtures.ts";

beforeAll(bootstrapTestRegistries);

test("goal preemption stops the old owner before the new one starts and does not restart retained goals", () => {
  const { runtime } = makeRuntime();
  const context = new GoalContext(
    runtime.world,
    new Drifter(runtime.world.allocEntityId()),
  );
  const events: string[] = [];
  class TestGoal extends Goal<Drifter> {
    enabled = true;
    constructor(
      readonly name: string,
      priority: number,
    ) {
      super(priority, ["move"]);
    }
    canStart() {
      return this.enabled;
    }
    shouldContinue() {
      return this.enabled;
    }
    start() {
      events.push(`${this.name}:start`);
    }
    stop() {
      events.push(`${this.name}:stop`);
    }
    tick() {
      events.push(`${this.name}:tick`);
    }
  }
  const selector = new GoalSelector<Drifter>();
  const high = new TestGoal("high", 0);
  high.enabled = false;
  const low = new TestGoal("low", 1);
  selector.add(low);
  selector.add(high);
  selector.tick(context);
  selector.tick(context);
  high.enabled = true;
  selector.tick(context);
  expect(events).toEqual([
    "low:start",
    "low:tick",
    "low:tick",
    "low:stop",
    "high:start",
    "high:tick",
  ]);
  expect(selector.hasActiveControl("move")).toBe(true);
  selector.clear(context);
  selector.clear(context);
  expect(events.filter((event) => event === "high:stop")).toHaveLength(1);
  expect(selector.hasActiveControl("move")).toBe(false);
});

test("jump phases preserve windup, airborne, single landing impact, and cooldown timing", () => {
  const { runtime } = makeRuntime();
  const world = runtime.world;
  const self = new Megaknight(world.allocEntityId());
  self.x = 1000;
  self.y = 1000;
  world.spawn(self);
  const baseHitboxes = self.hitboxes;
  const target = spawnPlayerLikeDynamic(runtime, 1040, 1000);
  const initialHp = target.hp;
  self.targetId = target.id;
  world.ensureSpatialIndex();
  const goal = new JumpAttackGoal<Megaknight>(0, "base", 40, 12, 80, 4000);
  const context = new GoalContext(world, self);
  expect(goal.canStart(context)).toBe(true);
  goal.start(context);
  for (let tick = 0; tick < 11; tick++) {
    world.tick = tick;
    goal.tick(context);
  }
  expect(target.hp).toBe(initialHp);
  world.tick = 11;
  goal.tick(context);
  expect(target.hp).toBe(initialHp - 40);
  for (let tick = 12; tick < 23; tick++) {
    world.tick = tick;
    goal.tick(context);
  }
  expect(target.hp).toBe(initialHp - 40);
  expect(goal.shouldContinue(context)).toBe(false);
  goal.stop(context);
  world.tick = 71;
  expect(goal.canStart(context)).toBe(false);
  world.tick = 72;
  expect(goal.canStart(context)).toBe(true);
  goal.start(context);
  goal.tick(context);
  goal.stop(context);
  expect(goal.shouldContinue(context)).toBe(false);
  expect(self.hitboxes).toEqual(baseHitboxes);
});

test("airstrike warnings detonate once and cancellation discards pending blasts", () => {
  const { runtime } = makeRuntime();
  const world = runtime.world;
  const self = new Drifter(world.allocEntityId());
  self.x = 1000;
  self.y = 1000;
  const context = new GoalContext(world, self);
  const goal = new WitherAirstrikeGoal<Drifter>(0);
  for (let i = 0; i < 600; i++) goal.canStart(context);
  self.targetId = 123;
  for (let i = 0; i < 500; i++) expect(goal.canStart(context)).toBe(false);
  expect(goal.canStart(context)).toBe(true);
  goal.start(context);
  expect(
    world.events.filter((event) => event.type === "wither_airstrike_warning"),
  ).toHaveLength(14);
  world.tick += 49;
  goal.tick(context);
  expect(
    world.events.filter((event) => event.type === "explosion"),
  ).toHaveLength(0);
  world.tick++;
  goal.tick(context);
  goal.tick(context);
  expect(
    world.events.filter((event) => event.type === "explosion"),
  ).toHaveLength(14);
  expect(goal.shouldContinue(context)).toBe(false);
  goal.stop(context);
  for (let i = 0; i < 500; i++) goal.canStart(context);
  expect(goal.canStart(context)).toBe(true);
  goal.start(context);
  goal.stop(context);
  world.tick += 50;
  goal.tick(context);
  expect(
    world.events.filter((event) => event.type === "explosion"),
  ).toHaveLength(14);
});

test("rotating beams fire for exactly the active duration and stop on interruption", () => {
  const { runtime } = makeRuntime();
  const self = new Drifter(runtime.world.allocEntityId());
  self.x = 1000;
  self.y = 1000;
  self.targetId = 123;
  const context = new GoalContext(runtime.world, self);
  const goal = new WitherRotatingBeamGoal<Drifter>(0);
  for (let i = 0; i < 420; i++) expect(goal.canStart(context)).toBe(false);
  expect(goal.canStart(context)).toBe(true);
  goal.start(context);
  for (let i = 0; i < 140; i++) {
    expect(goal.shouldContinue(context)).toBe(true);
    goal.tick(context);
  }
  expect(goal.shouldContinue(context)).toBe(false);
  expect(
    runtime.world.events.filter((event) => event.type === "wither_beam"),
  ).toHaveLength(560);
  goal.stop(context);
  goal.tick(context);
  expect(
    runtime.world.events.filter((event) => event.type === "wither_beam"),
  ).toHaveLength(560);
  goal.start(context);
  goal.tick(context);
  goal.stop(context);
  expect(goal.shouldContinue(context)).toBe(false);
});
