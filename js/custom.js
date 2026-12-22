const dateInput = document.getElementById("date");

if (dateInput) {
  const today = new Date();

  // Format as YYYY-MM-DD in the visitor's own time zone
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  dateInput.min = `${year}-${month}-${day}`;
}
