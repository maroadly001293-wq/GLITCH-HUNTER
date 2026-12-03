// The player's krept (currency). The future shop will use Wallet.spend(...).
const Wallet = (function () {
  const KEY = "glitchHunterKrept";
  let balance = 0;

  try {
    balance = Math.max(0, parseInt(localStorage.getItem(KEY) || "0", 10) || 0);
  } catch (e) {}

  function save() {
    try {
      localStorage.setItem(KEY, String(balance));
    } catch (e) {}
  }

  return {
    get() {
      return balance;
    },
    add(n) {
      balance += Math.max(0, Math.floor(n));
      save();
    },
    spend(n) {
      n = Math.floor(n);
      if (n > 0 && balance >= n) {
        balance -= n;
        save();
        return true;
      }
      return false;
    }
  };
})();
