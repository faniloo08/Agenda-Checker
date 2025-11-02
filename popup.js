document.getElementById("generate").addEventListener("click", () => {
  setStatus("Connexion Google…");

  chrome.runtime.sendMessage({ action: "fetchSlots" }, response => {
    if (!response) {
      setStatus("Échec de la connexion Google");
      return;
    }

    if (!response.ok) {
      setStatus("Erreur: " + (response.error || "Inconnue"));
      return;
    }

    const result = response.slots.join("\n\n");
    document.getElementById("result").innerText =
      result || "Aucune dispo trouvée pour des créneaux de 30min";
    
    setStatus("✔ Terminé");
  });
});

function setStatus(t){
  document.getElementById("status").innerText = t;
}
