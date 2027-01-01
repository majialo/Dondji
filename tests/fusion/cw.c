// cc -IApp -Wall -Wextra -Werror -fsanitize=address,undefined -no-pie tests/fusion/cw.c -o /tmp/cwtest
#include <assert.h>
#include <stdio.h>
#define ENABLE_DOPPLER
#define CW_HOST_TEST
#include "app/cw.c"

static void run(unsigned n, KEY_Code_t key, bool down)
{
    while (n--) updateCW(key, down, 1);
}
static void idle(unsigned n) { run(n, KEY_INVALID, false); }
static void tap(KEY_Code_t key) { run(3, key, false); idle(3); }

int main(void)
{
    static const char *ref[] = {
        ".-", "-...", "-.-.", "-..", ".", "..-.", "--.", "....", "..", ".---",
        "-.-", ".-..", "--", "-.", "---", ".--.", "--.-", ".-.", "...", "-",
        "..-", "...-", ".--", "-..-", "-.--", "--..", "-----", ".----",
        "..---", "...--", "....-", ".....", "-....", "--...", "---..", "----."
    };
    initCW();
    tap(KEY_MENU);
    for (int i=2; i<=9; i++) {
        const char *p = MENU_GetMemNameLettersByKey(i);
        for (int j=0; p[j]; j++) { tap(i); tap(j+1); }
    }
    tap(KEY_2);
    tap(KEY_4);
    assert(cw.candidate == 2);
    tap(KEY_EXIT);
    assert(!cw.candidate);
    tap(KEY_F);
    for (int i=0; i<10; i++) tap(i);
    assert(!strcmp(cw.text, "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"));
    for (int i=0; i<36; i++) {
        encode(cw.text[i]);
        assert(!strcmp(cw.code, ref[i]) && DecodeMorse(cw.code) == cw.text[i]);
    }
    tap(KEY_EXIT);
    assert(strlen(cw.text) == 35);
    for (int i=0; i<1000; i++) tap(i%10);
    assert(strlen(cw.text)==CAP-1 && cw.text[0]=='7' && cw.text[CAP-2]=='9');
    run(55, KEY_EXIT, false);
    assert(cw.quit);

    // A dot, internal gap, dash, letter gap, E, word gap, T, loop gap.
    const unsigned units[] = {1,1,3,3,1,7,3,7};
    for (int speed=5; speed<=40; speed++) {
        initCW();
        cw.speed = speed;
        cw.editor = cw.loop = true;
        strcpy(cw.text, "AE T");
        run(1, KEY_INVALID, true);
        unsigned elapsed=0, target=0;
        for (int i=0; i<80; i++) {
            bool on = audible();
            assert(on == !(i&1));
            target += units[i%8]*T;
            do { idle(1); elapsed += speed; assert(elapsed < target+speed); }
            while (audible()==on);
            assert(elapsed >= target);
        }
        initCW();
        cw.speed = speed;
        run(1, KEY_SIDE1, false);
        for (int tick=0; tick<12*T/speed; tick++) {
            run(1, KEY_SIDE1, false);
            assert(audible() == ((tick*speed/T)%2 == 0));
        }
    }

    initCW();
    run(15, KEY_INVALID, true);
    idle(6);
    run(16, KEY_INVALID, true);
    idle(24);
    assert(!strcmp(cw.pending,".-"));
    idle(1);
    assert(!strcmp(cw.manual,"A"));
    idle(32);
    tap(KEY_1);
    assert(!strcmp(cw.manual,"A "));
    tap(KEY_SIDE2);
    idle(20);
    assert(!audible() && !strcmp(cw.pending,"-"));
    tap(KEY_0);
    assert(!*cw.pending);
    tap(KEY_0);
    assert(!strcmp(cw.manual,"A"));
    run(321, KEY_SIDE2, false);
    assert(strlen(cw.pending)==8);
    idle(55);
    assert(!strcmp(cw.manual,"A?"));
    run(60,KEY_0,false);
    idle(3);
    assert(!*cw.manual && !*cw.pending);
    for (int i=0; i<500; i++) { tap(KEY_SIDE1); idle(31); }
    assert(strlen(cw.manual)==CAP-1);
    tap(KEY_MENU);
    tap(KEY_8); tap(KEY_1);
    run(2,KEY_INVALID,true);
    idle(2);
    run(1,KEY_INVALID,true);
    assert(!audible() && cw.state==PAUSE);
    int remaining=cw.left;
    idle(100);
    tap(KEY_MENU);
    assert(!cw.editor && strlen(cw.manual)==CAP-1);
    tap(KEY_MENU);
    assert(cw.editor && !strcmp(cw.text,"T") && cw.left==remaining);
    run(1,KEY_INVALID,true);
    assert(audible());
    idle(20);
    assert(cw.state==STOP);
    tap(KEY_SIDE1);
    assert(audible());
    tap(KEY_SIDE2);
    assert(cw.loop);
    tap(KEY_MENU);
    run(5,KEY_INVALID,true);
    run(3,KEY_EXIT,true);
    assert(cw.quit && !audible());
    initCW();
    for (int i=0; i<50; i++) tap(KEY_UP);
    assert(cw.speed==40);
    for (int i=0; i<50; i++) tap(KEY_DOWN);
    assert(cw.speed==5);
    puts("CW 36 symbols, 36 rates, playback edges, editing and keying passed");
}
