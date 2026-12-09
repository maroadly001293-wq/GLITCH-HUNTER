// The player's krept (currency). Every change is written to localStorage immediately,
// before add()/spend() return, so nothing is lost if the phone locks or the page closes.
//   Wallet.get()      -> current balance
//   Wallet.add(n)     -> earn n krept
//   Wallet.spend(n)   -> true and the krept is taken, or false (not enough) and nothing changes
//   Wallet.can(n)     -> true if the player can afford n
//   Wallet.on(fn) / Wallet.off(fn) -> fn(balance) runs after every change (the store uses it live)
const Wallet = (function () {
  const KEY = "glitchHunterKrept";
  let balance = 0;
  const listeners = [];

  function read() {
    try {
      return Math.max(0, parseInt(localStorage.getItem(KEY) || "0", 10) || 0);
    } catch (e) {
      return balance;
    }
  }
  balance = read();

  function save() {
    try {
      localStorage.setItem(KEY, String(balance));
    } catch (e) {}
  }
  function changed() {
    save();
    listeners.slice().forEach((fn) => {
      try {
        fn(balance);
      } catch (e) {}
    });
  }

  // another tab changed the balance: follow it
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    balance = read();
    listeners.slice().forEach((fn) => {
      try {
        fn(balance);
      } catch (err) {}
    });
  });

  return {
    get() {
      return balance;
    },
    can(n) {
      n = Math.floor(n);
      return n >= 0 && balance >= n;
    },
    add(n) {
      n = Math.max(0, Math.floor(n));
      if (!n) return;
      balance += n;
      changed();
    },
    spend(n) {
      n = Math.floor(n);
      if (n > 0 && balance >= n) {
        balance -= n;
        changed();
        return true;
      }
      return false;
    },
    on(fn) {
      listeners.push(fn);
    },
    off(fn) {
      const i = listeners.indexOf(fn);
      if (i !== -1) listeners.splice(i, 1);
    }
  };
})();
