#!/bin/bash
# Double-click on demo day: opens the 9 laptop screens of the judges' demo, in order, in a new Chrome window.
# Tabs 1-2 (sign-in, set up a business) are on 127.0.0.1, so finishing it never signs Suresh out of the other tabs (on localhost).
# Pedhi must already be running on port 3100. Sign in as Suresh in the third tab (People). Day close is in the left menu; the others follow.
B=http://localhost:3100
open -na "Google Chrome" --args --new-window "http://127.0.0.1:3100/login" "http://127.0.0.1:3100/setup" "$B/team" "$B/" "$B/sales" "$B/inventory" "$B/customers" "$B/ask" "$B/books"
