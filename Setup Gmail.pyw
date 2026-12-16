import json
import queue
import shutil
import subprocess
import threading
import tkinter as tk
import webbrowser
from pathlib import Path

root = tk.Tk()
root.title("Axiom AI - Connect Gmail")
root.configure(bg="#fafaf5")
root.resizable(False, False)
base = Path(__file__).resolve().parent
events = queue.Queue()
pine = "#103f33"

def label(text, size=10, color="#344f44", bold=False):
    item = tk.Label(root, text=text, font=("Segoe UI", size, "bold" if bold else "normal"),
                    bg="#fafaf5", fg=color, justify="left", anchor="w", wraplength=405)
    item.pack(fill="x", padx=30, pady=(10, 3))
    return item

def field(mask=""):
    box = tk.Entry(root, show=mask, font=("Segoe UI", 12), width=36, relief="solid",
                   borderwidth=1, exportselection=False)
    box.pack(fill="x", padx=30, ipady=6)
    return box

tk.Label(root, text="Axiom AI    /    Email setup", bg=pine, fg="#ffdb97",
         font=("Georgia", 15), anchor="w", padx=30, pady=18).pack(fill="x")
label("Connect Gmail", 18, pine, True)
label("Use a Google app password for member and admin emails. Your regular Gmail password is not needed.")
link = label("Open Google App Passwords ↗", 10, "#006842", True)
link.config(cursor="hand2")
link.bind("<Button-1>", lambda _: webbrowser.open("https://myaccount.google.com/apppasswords"))
label("Sender Gmail address", 10, pine, True)
address = field()
label("16-character app password", 10, pine, True)
secret = field("*")
status = label("Axiom checks the login with Google and saves it encrypted on this PC. No test email is sent.")
status.config(height=4)

def check(email, password):
    try:
        # Pass credentials through an anonymous pipe, never through command arguments.
        node = shutil.which("node.exe")
        if not node:
            raise FileNotFoundError
        result = subprocess.run(
            [node, "--env-file-if-exists=.env", "--import", "tsx", "server/setup-gmail.ts", "--form"],
            input=json.dumps({"email": email, "password": password}), cwd=base,
            capture_output=True, text=True, timeout=50, creationflags=subprocess.CREATE_NO_WINDOW)
        if result.returncode == 0 and "Gmail connected." in result.stdout:
            events.put((True, "Gmail connected. Refresh your private admin portal or request a new verification link."))
        elif "Google rejected" in result.stderr:
            events.put((False, "Google rejected this login. Check the sender address and create a fresh app password."))
        else:
            events.put((False, "Connection failed. Check internet access, Gmail SMTP port 465 and the Axiom mail settings."))
    except (OSError, subprocess.SubprocessError):
        events.put((False, "Unable to run the connection check. Check Node.js and your network, then try again."))

def poll():
    try:
        ok, note = events.get_nowait()
    except queue.Empty:
        root.after(150, poll)
        return
    status.config(text=note, fg=pine if ok else "#952d21")
    button.config(state="normal", text="Done" if ok else "Try again", command=root.destroy if ok else submit)
    if not ok:
        for box in (address, secret):
            box.config(state="normal")
        secret.focus_set()

def submit():
    email = address.get().strip().lower()
    password = "".join(secret.get().split())
    if "@" not in email or "." not in email.split("@")[-1] or len(password) != 16:
        status.config(text="Enter a valid sender email and the 16-character Google app password.", fg="#952d21")
        return
    secret.delete(0, "end")
    for item in (address, secret, button):
        item.config(state="disabled")
    status.config(text="Checking the sender login with Gmail…", fg=pine)
    threading.Thread(target=check, args=(email, password), daemon=True).start()
    poll()

button = tk.Button(root, text="Connect Gmail", bg=pine, fg="white", activebackground="#185945",
                   activeforeground="white", font=("Segoe UI", 11, "bold"), relief="flat", command=submit)
button.pack(fill="x", padx=30, ipady=7, pady=(0, 26))
root.update_idletasks()
root.geometry("+%d+%d" % (max(0,(root.winfo_screenwidth()-root.winfo_reqwidth())//2),
                          max(0,(root.winfo_screenheight()-root.winfo_reqheight())//2)))
root.attributes("-topmost", True)
root.lift()
address.focus_force()
root.after(3500, lambda: root.attributes("-topmost", False))
root.mainloop()
