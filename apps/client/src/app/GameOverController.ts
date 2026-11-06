import type { AppElements } from "@client/app/AppElements.ts";
import type { GameClient } from "@client/client/GameClient.ts";
import type { SessionUiController } from "@client/app/session/SessionUiController.ts";
import type {
  GameCompleteMessage,
  GameOverMessage,
} from "@shared/net/protocol.ts";

type GameOverControllerOptions = {
  elements: AppElements;
  gameClient: GameClient;
  sessionUiController: SessionUiController;
};

export function createGameOverController({
  elements,
  gameClient,
  sessionUiController,
}: GameOverControllerOptions): void {
  const overlay = elements.gameOverOverlay;
  const kickerEl = elements.gameOverKicker;
  const titleEl = elements.gameOverTitle;
  const durationEl = elements.gameOverDuration;
  const wavesEl = elements.gameOverWaves;
  const returnBtn = elements.gameOverReturnBtn;
  const playAgainBtn = elements.gameOverPlayAgainBtn;
  const homeBtn = elements.gameOverHomeBtn;

  const state: {
    kind: "hidden" | "win" | "lose";
    closePolicy: "hide" | "preserve_once";
  } = { kind: "hidden", closePolicy: "hide" };

  function syncVisibility(): void {
    if (overlay) overlay.hidden = state.kind === "hidden";
  }

  function showWin(msg: GameCompleteMessage): void {
    state.kind = "win";
    if (kickerEl) kickerEl.textContent = "Extraction Complete";
    if (titleEl) {
      titleEl.textContent = "YOUR TEAM ESCAPED";
      titleEl.className = "game-over-title game-over-title--win";
    }
    if (durationEl) {
      durationEl.textContent = formatClock(
        Math.floor(msg.gameDurationMs / 1000),
      );
    }
    if (wavesEl) wavesEl.textContent = String(msg.wavesCompleted);
    if (playAgainBtn) playAgainBtn.hidden = false;
    syncVisibility();
  }

  function showLose(msg: GameOverMessage): void {
    state.kind = "lose";
    if (kickerEl) kickerEl.textContent = "All Players Down";
    if (titleEl) {
      titleEl.textContent = "YOU WERE OVERWHELMED";
      titleEl.className = "game-over-title game-over-title--lose";
    }
    if (durationEl) {
      durationEl.textContent = formatClock(
        Math.floor(msg.gameDurationMs / 1000),
      );
    }
    if (wavesEl) wavesEl.textContent = String(msg.wavesCompleted);
    if (playAgainBtn) playAgainBtn.hidden = false;
    syncVisibility();
  }

  function hide(): void {
    state.kind = "hidden";
    syncVisibility();
  }

  function returnToMenu(): void {
    hide();
    state.closePolicy = "preserve_once";
    gameClient.stop();
    sessionUiController.showMenu();
  }

  function returnToLobby(): void {
    hide();
    sessionUiController.showPlaying();
    gameClient.clearMovementSuppressions();
    gameClient.requestLeaveLobby();
  }

  function playAgain(): void {
    hide();
    sessionUiController.showPlaying();
    gameClient.clearMovementSuppressions();
    gameClient.requestJoinLobby();
  }

  returnBtn?.addEventListener("click", returnToLobby);
  playAgainBtn?.addEventListener("click", playAgain);
  homeBtn?.addEventListener("click", returnToMenu);

  gameClient.onGameCompleted((msg) => {
    state.closePolicy = "preserve_once";
    showWin(msg);
  });

  gameClient.onGameOver((msg) => {
    state.closePolicy = "preserve_once";
    showLose(msg);
  });

  gameClient.networkClient.onClose(() => {
    if (state.closePolicy === "preserve_once") {
      state.closePolicy = "hide";
      return;
    }
    hide();
  });
}

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
